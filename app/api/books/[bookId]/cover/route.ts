import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ bookId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { bookId } = await context.params;
  const supabase = await createClient();
  const { data: book, error: bookError } = await supabase
    .from("books")
    .select("id,cover_path,status")
    .eq("id", bookId)
    .eq("status", "approved")
    .maybeSingle();

  if (bookError || !book?.cover_path) {
    return Response.json({ error: "Book cover not found or not available." }, { status: 404 });
  }

  const { data: cover, error: coverError } = await supabase.storage
    .from("book-covers")
    .download(book.cover_path);

  if (coverError || !cover) {
    return Response.json({ error: "The book cover is temporarily unavailable." }, { status: 503 });
  }

  const bytes = new Uint8Array(await cover.arrayBuffer());
  const isPng = bytes.length >= 8 &&
    bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 &&
    bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10;
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp = bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  const contentType = isPng ? "image/png" : isJpeg ? "image/jpeg" : isWebp ? "image/webp" : null;
  if (!contentType) {
    return Response.json({ error: "The stored cover has an unsupported image type." }, { status: 415 });
  }

  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
