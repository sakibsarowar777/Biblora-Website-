import {NextResponse,type NextRequest} from "next/server";
import {createClient} from "@/lib/supabase/server";
export async function GET(request:NextRequest){const url=request.nextUrl,code=url.searchParams.get("code"),next=url.searchParams.get("next")||"/";const safe=next.startsWith("/")&&!next.startsWith("//")?next:"/";if(code){const supabase=await createClient();const result=await supabase.auth.exchangeCodeForSession(code);if(!result.error)return NextResponse.redirect(new URL(safe,url.origin));}return NextResponse.redirect(new URL("/login?auth=callback_error",url.origin));}
