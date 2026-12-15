import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { LanguageProvider } from "@/components/language-provider";
import { PwaRegister } from "@/components/pwa-register";
import { getAcceptLanguage, getCountryDefaultLanguage, getLanguageDirection } from "@/lib/i18n/languages";
import "./globals.css";

export const metadata: Metadata = {
  title: "Biblora — One World. Endless Books.",
  description: "A free multilingual library for discovering books and knowledge from around the world.",
  applicationName: "Biblora",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Biblora" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};
export const viewport: Viewport = { themeColor: "#090d1f", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers();
  const countryCode = requestHeaders.get("x-vercel-ip-country")?.toUpperCase() ?? null;
  const initialLanguage = getCountryDefaultLanguage(countryCode) ?? getAcceptLanguage(requestHeaders.get("accept-language")) ?? "en";
  return <html lang={initialLanguage} dir={getLanguageDirection(initialLanguage)}>
    <body><LanguageProvider initialLanguage={initialLanguage} countryCode={countryCode}>{children}<PwaRegister /></LanguageProvider></body>
  </html>;
}
