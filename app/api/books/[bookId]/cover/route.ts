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

  const contentType = ["image/jpeg", "image/png", "image/webp"].includes(cover.type)
    ? cover.type
    : null;
  if (!contentType) {
    return Response.json({ error: "The stored cover has an unsupported image type." }, { status: 415 });
  }

  return new Response(new Uint8Array(await cover.arrayBuffer()), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(cover.size),
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
