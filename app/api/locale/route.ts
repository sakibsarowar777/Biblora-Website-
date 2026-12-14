import { headers } from "next/headers";
import { getAcceptLanguage, getCountryDefaultLanguage } from "@/lib/i18n/languages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const requestHeaders = await headers();
  const countryCode = requestHeaders.get("x-vercel-ip-country")?.toUpperCase() ?? null;
  const countryLanguage = getCountryDefaultLanguage(countryCode);
  const browserLanguage = getAcceptLanguage(requestHeaders.get("accept-language"));
  return Response.json({
    countryCode,
    languageCode: countryLanguage ?? browserLanguage ?? "en",
    source: countryLanguage ? "country" : browserLanguage ? "browser" : "fallback",
  }, {
    headers: {
      "Cache-Control": "private, no-store",
      Vary: "Accept-Language, X-Vercel-IP-Country",
    },
  });
}
