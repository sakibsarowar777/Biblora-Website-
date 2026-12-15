import {NextResponse,type NextRequest} from "next/server";
import {createClient} from "@/lib/supabase/server";

export async function GET(request:NextRequest){
  const url=request.nextUrl;
  const code=url.searchParams.get("code");
  const next=url.searchParams.get("next") || "/";
  let target: URL;
  try {
    const candidate = new URL(next, url.origin);
    target = candidate.origin === url.origin ? candidate : new URL("/", url.origin);
  } catch {
    target = new URL("/", url.origin);
  }

  if(code){
    const supabase=await createClient();
    const result=await supabase.auth.exchangeCodeForSession(code);
    if(!result.error) return NextResponse.redirect(target);
  }
  return NextResponse.redirect(new URL("/login?auth=callback_error",url.origin));
}
