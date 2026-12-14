import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ bookId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { bookId } = await context.params;
  const supabase = await createClient();
  const { data: book, error } = await supabase
    .from("books")
    .select("id,title,pdf_path,status")
    .eq("id", bookId)
    .eq("status", "approved")
    .maybeSingle();

  if (error || !book) return Response.json({ error: "Book not found or not available." }, { status: 404 });

  const { data: file, error: storageError } = await supabase.storage
    .from("book-files")
    .download(book.pdf_path);

  if (storageError || !file) {
    return Response.json({ error: "The book file is temporarily unavailable." }, { status: 503 });
  }

  const filename = (book.title || "Biblora book").replace(/[\\/:*?"<>|\r\n]/g, "_").slice(0, 100) + ".pdf";
  return new Response(new Uint8Array(await file.arrayBuffer()), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Content-Length": String(file.size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
