import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { getLanguageLabel, normalizeLanguageCode } from "@/lib/i18n/languages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type RouteContext = { params: Promise<{ bookId: string }> };
type PdfTextItem = { str?: string };

function splitText(input: string, limit = 3500): string[] {
  const text = input.trim();
  if (!text) return [];
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > limit) {
    let cut = remaining.lastIndexOf(" ", limit);
    if (cut < Math.floor(limit * 0.55)) cut = limit;
    chunks.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

async function translateChunks(
  chunks: string[],
  target: string,
  source: string | null,
  engineUrl: string,
  engineKey: string,
) {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  if (chunks.length === 0 || chunks.length > 40 || totalLength > 20000) {
    throw new Error("PAGE_TEXT_TOO_LARGE");
  }
  const translated: string[] = [];
  for (const chunk of chunks) {
    const response = await fetch(engineUrl + "/v1/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + engineKey },
      body: JSON.stringify({
        text: chunk,
        target_language: getLanguageLabel(target),
        source_language: source ? getLanguageLabel(source) : undefined,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(240000),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || typeof payload?.translated_text !== "string") {
      throw new Error("TRANSLATION_ENGINE_ERROR");
    }
    translated.push(payload.translated_text);
  }
  return translated;
}

async function translateScannedPdfPage(
  pdfFile: Blob,
  pageNumber: number,
  target: string,
  source: string | null,
  engineUrl: string,
  engineKey: string,
) {
  const form = new FormData();
  form.append("file", pdfFile, "source.pdf");
  form.append("page_number", String(pageNumber));
  form.append("target_language", getLanguageLabel(target));
  if (source) form.append("source_language", getLanguageLabel(source));
  const response = await fetch(engineUrl + "/v1/translate-pdf-page", {
    method: "POST",
    headers: { Authorization: "Bearer " + engineKey },
    body: form,
    cache: "no-store",
    signal: AbortSignal.timeout(240000),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || typeof payload?.source_text !== "string" || typeof payload?.translated_text !== "string") {
    throw new Error("SCANNED_PAGE_ENGINE_ERROR");
  }
  return { sourceText: payload.source_text, translatedText: payload.translated_text };
}

export async function POST(request: Request, context: RouteContext) {
  const { bookId } = await context.params;
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  const user = authData?.user;
  if (authError || !user) return Response.json({ error: "Sign in to translate a book." }, { status: 401 });

  let body: { targetLanguage?: unknown; pageNumber?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const targetLanguage = normalizeLanguageCode(typeof body.targetLanguage === "string" ? body.targetLanguage : null);
  const pageNumber = Number(body.pageNumber);
  if (!targetLanguage || !Number.isInteger(pageNumber) || pageNumber < 1) {
    return Response.json({ error: "Choose a supported language and a valid page number." }, { status: 400 });
  }

  const { data: book, error: bookError } = await supabase
    .from("books")
    .select("id,title,pdf_path,language_code,page_count,rights_type,uploader_id,allow_translation,status")
    .eq("id", bookId)
    .eq("status", "approved")
    .maybeSingle();

  if (bookError || !book) return Response.json({ error: "Book not found or not available." }, { status: 404 });

  const sourceLanguage = normalizeLanguageCode(book.language_code);
  if (sourceLanguage === targetLanguage) {
    return Response.json({ error: "This book is already in the selected language." }, { status: 400 });
  }

  const rightsPermitTranslation =
    book.rights_type === "public_domain" ||
    (book.rights_type === "original_work" && book.uploader_id === user.id) ||
    book.allow_translation === true;

  if (!rightsPermitTranslation) {
    return Response.json({
      error: "Translation is not enabled for this book's rights. The rights holder or an administrator must authorize translated editions first.",
      code: "TRANSLATION_NOT_AUTHORIZED",
    }, { status: 403 });
  }

  const engineUrl = process.env.BIBLORA_TRANSLATION_URL?.replace(/\/+$/, "");
  const engineKey = process.env.BIBLORA_ENGINE_API_KEY;
  if (!engineUrl || !engineKey) {
    return Response.json({
      error: "Biblora's self-hosted translation engine is not connected yet.",
      code: "TRANSLATION_ENGINE_NOT_CONFIGURED",
    }, { status: 503 });
  }

  const { data: pdfFile, error: fileError } = await supabase.storage
    .from("book-files")
    .download(book.pdf_path);
  if (fileError || !pdfFile) return Response.json({ error: "The private PDF could not be opened." }, { status: 503 });
  if (pdfFile.size > 50 * 1024 * 1024) {
    return Response.json({ error: "This PDF exceeds the current 50 MB processing limit." }, { status: 413 });
  }

  const pdfBytes = new Uint8Array(await pdfFile.arrayBuffer());
  const checksum = createHash("sha256").update(pdfBytes).digest("hex");

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = pdfjs.getDocument({
    data: pdfBytes,
    useSystemFonts: true,
    disableFontFace: true,
  });
  let pdfDocument;
  try {
    pdfDocument = await loadingTask.promise;
  } catch {
    await loadingTask.destroy().catch(() => undefined);
    return Response.json({ error: "This PDF could not be parsed. It may be damaged or use an unsupported encoding." }, { status: 422 });
  }

  try {
    if (pageNumber > pdfDocument.numPages) {
      return Response.json({ error: "The requested page is beyond the end of this PDF." }, { status: 400 });
    }

    let translation = null;
    const ownTranslation = await supabase.from("book_translations")
      .select("id,status,page_count")
      .eq("book_id", book.id)
      .eq("target_language_code", targetLanguage)
      .eq("source_checksum", checksum)
      .eq("created_by", user.id)
      .maybeSingle();

    if (ownTranslation.data) translation = ownTranslation.data;

    if (!translation) {
      const created = await supabase.from("book_translations").insert({
        book_id: book.id,
        source_language_code: sourceLanguage ?? "und",
        target_language_code: targetLanguage,
        source_checksum: checksum,
        provider: "biblora-index-translate-2b-self-hosted",
        status: "partial",
        page_count: pdfDocument.numPages,
        created_by: user.id,
      }).select("id,status,page_count").single();

      if (created.error || !created.data) {
        return Response.json({ error: "Could not start a translation job. Please retry." }, { status: 409 });
      }
      translation = created.data;
    }

    const cached = await supabase.from("book_translation_pages")
      .select("page_number,source_text,translated_text")
      .eq("translation_id", translation.id)
      .eq("page_number", pageNumber)
      .maybeSingle();

    if (cached.data) {
      return Response.json({
        translationId: translation.id,
        pageNumber,
        totalPages: pdfDocument.numPages,
        sourceLanguage: sourceLanguage ?? "auto",
        targetLanguage,
        pages: [cached.data],
        cached: true,
        status: translation.status,
      });
    }

    if (translation.status === "completed") {
      return Response.json({ error: "This translation is marked complete but the requested page is missing. Please contact support." }, { status: 409 });
    }

    const pdfPage = await pdfDocument.getPage(pageNumber);
    const textContent = await pdfPage.getTextContent();
    let sourceText = (textContent.items as PdfTextItem[])
      .map((item) => typeof item.str === "string" ? item.str : "")
      .filter(Boolean)
      .join(" ")
      .replace(/[\t\u00a0 ]+/g, " ")
      .replace(/ *\n */g, "\n")
      .trim();

    let translatedText: string | null = null;
    if (!sourceText || sourceText.replace(/\s/g, "").length < 12) {
      try {
        const scanned = await translateScannedPdfPage(pdfFile, pageNumber, targetLanguage, sourceLanguage, engineUrl, engineKey);
        sourceText = scanned.sourceText;
        translatedText = scanned.translatedText;
      } catch {
        return Response.json({
          error: "The local visual scanner could not read this scanned page. Try a clearer scan or a higher-capacity model.",
          code: "LOCAL_SCANNER_FAILED",
          pageNumber,
        }, { status: 422 });
      }
    }

    const quota = await supabase.rpc("consume_translation_quota", { p_pages: 1 });
    if (quota.error) return Response.json({ error: "Could not check the daily translation limit." }, { status: 503 });
    if (quota.data !== true) {
      return Response.json({ error: "Daily translation allowance reached. The current limit is 10 new pages per account per day." }, { status: 429 });
    }

    if (!translatedText) {
      const chunks = splitText(sourceText);
      try {
        const translatedChunks = await translateChunks(chunks, targetLanguage, sourceLanguage, engineUrl, engineKey);
        translatedText = translatedChunks.join("\n\n");
      } catch (error) {
        const message = error instanceof Error ? error.message : "Translation failed.";
        if (message === "PAGE_TEXT_TOO_LARGE") {
          return Response.json({ error: "This page contains too much text for one safe translation request. It needs paragraph-level processing." }, { status: 413 });
        }
        return Response.json({ error: "Biblora's self-hosted translation engine is unavailable or returned an incomplete result." }, { status: 503 });
      }
    }


    const saved = await supabase.from("book_translation_pages").upsert({
      translation_id: translation.id,
      page_number: pageNumber,
      source_text: sourceText,
      translated_text: translatedText,
    }, { onConflict: "translation_id,page_number" }).select("page_number,source_text,translated_text").single();

    if (saved.error || !saved.data) {
      return Response.json({ error: "Translation succeeded but could not be saved. Please retry this page." }, { status: 503 });
    }

    const pageCountResult = await supabase.from("book_translation_pages")
      .select("id", { count: "exact", head: true })
      .eq("translation_id", translation.id);
    const completed = (pageCountResult.count ?? 0) >= pdfDocument.numPages;

    await supabase.from("book_translations")
      .update({ status: completed ? "completed" : "partial", page_count: pdfDocument.numPages, updated_at: new Date().toISOString() })
      .eq("id", translation.id)
      .eq("created_by", user.id);

    return Response.json({
      translationId: translation.id,
      pageNumber,
      totalPages: pdfDocument.numPages,
      sourceLanguage: sourceLanguage ?? "auto",
      targetLanguage,
      pages: [saved.data],
      cached: false,
      status: completed ? "completed" : "partial",
      translationNotice: "Biblora local AI translation: review important names, technical terms, tables and legal or medical content against the original.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } finally {
    await loadingTask.destroy();
  }
}
