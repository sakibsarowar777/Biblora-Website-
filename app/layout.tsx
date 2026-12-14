import type { Metadata, Viewport } from "next";
import { LanguageProvider } from "@/components/language-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Biblora — One World. Endless Books.",
  description: "A free multilingual library for discovering books and knowledge from around the world.",
  applicationName: "Biblora",
};
export const viewport: Viewport = { themeColor: "#090d1f", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><LanguageProvider>{children}</LanguageProvider></body></html>;
}
