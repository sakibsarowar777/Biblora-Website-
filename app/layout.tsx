import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { LanguageProvider } from "@/components/language-provider";
import { getAcceptLanguage, getCountryDefaultLanguage, getLanguageDirection } from "@/lib/i18n/languages";
import "./globals.css";

export const metadata: Metadata = {
  title: "Biblora — One World. Endless Books.",
  description: "A free multilingual library for discovering books and knowledge from around the world.",
  applicationName: "Biblora",
};
export const viewport: Viewport = { themeColor: "#090d1f", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers();
  const countryCode = requestHeaders.get("x-vercel-ip-country")?.toUpperCase() ?? null;
  const initialLanguage = getCountryDefaultLanguage(countryCode) ?? getAcceptLanguage(requestHeaders.get("accept-language")) ?? "en";
  return <html lang={initialLanguage} dir={getLanguageDirection(initialLanguage)}>
    <body><LanguageProvider initialLanguage={initialLanguage} countryCode={countryCode}>{children}</LanguageProvider></body>
  </html>;
}
