export const languageOptions = [
  { code: "en", label: "English", nativeName: "English", dir: "ltr" },
  { code: "bn", label: "Bengali", nativeName: "বাংলা", dir: "ltr" },
  { code: "hi", label: "Hindi", nativeName: "हिन्दी", dir: "ltr" },
  { code: "ur", label: "Urdu", nativeName: "اردو", dir: "rtl" },
  { code: "ar", label: "Arabic", nativeName: "العربية", dir: "rtl" },
  { code: "es", label: "Spanish", nativeName: "Español", dir: "ltr" },
  { code: "fr", label: "French", nativeName: "Français", dir: "ltr" },
  { code: "pt", label: "Portuguese", nativeName: "Português", dir: "ltr" },
  { code: "de", label: "German", nativeName: "Deutsch", dir: "ltr" },
  { code: "ru", label: "Russian", nativeName: "Русский", dir: "ltr" },
  { code: "zh", label: "Chinese", nativeName: "中文", dir: "ltr" },
  { code: "ja", label: "Japanese", nativeName: "日本語", dir: "ltr" },
  { code: "ko", label: "Korean", nativeName: "한국어", dir: "ltr" },
  { code: "id", label: "Indonesian", nativeName: "Bahasa Indonesia", dir: "ltr" },
  { code: "tr", label: "Turkish", nativeName: "Türkçe", dir: "ltr" },
  { code: "sw", label: "Swahili", nativeName: "Kiswahili", dir: "ltr" },
  { code: "vi", label: "Vietnamese", nativeName: "Tiếng Việt", dir: "ltr" },
  { code: "th", label: "Thai", nativeName: "ไทย", dir: "ltr" },
  { code: "ms", label: "Malay", nativeName: "Bahasa Melayu", dir: "ltr" },
  { code: "fa", label: "Persian", nativeName: "فارسی", dir: "rtl" },
] as const;

export type LanguageCode = (typeof languageOptions)[number]["code"];

const countryDefaults: Record<string, LanguageCode> = {
  BD: "bn", IN: "hi", PK: "ur", JP: "ja", KR: "ko", CN: "zh", TW: "zh",
  HK: "zh", FR: "fr", BE: "fr", DE: "de", AT: "de", ES: "es", MX: "es",
  AR: "es", CO: "es", CL: "es", PE: "es", BR: "pt", PT: "pt", RU: "ru",
  TR: "tr", ID: "id", MY: "ms", VN: "vi", TH: "th", IR: "fa", AF: "fa",
  SA: "ar", AE: "ar", EG: "ar", MA: "ar", TN: "ar", KE: "sw", TZ: "sw",
  UG: "sw", GB: "en", US: "en", CA: "en", AU: "en", NZ: "en", NG: "en",
  ZA: "en", SG: "en", PH: "en",
};

const supportedCodes = new Set<string>(languageOptions.map((item) => item.code));

export function normalizeLanguageCode(input?: string | null): LanguageCode | null {
  if (!input) return null;
  const base = input.trim().replace("_", "-").split("-")[0].toLowerCase();
  return supportedCodes.has(base) ? (base as LanguageCode) : null;
}

export function getCountryDefaultLanguage(country?: string | null): LanguageCode | null {
  return country ? countryDefaults[country.toUpperCase()] ?? null : null;
}

export function getAcceptLanguage(acceptLanguage?: string | null): LanguageCode | null {
  if (!acceptLanguage) return null;
  const ranked = acceptLanguage.split(",").map((entry) => {
    const [tag, quality] = entry.trim().split(";q=");
    return { tag, quality: quality ? Number(quality) : 1 };
  }).sort((a, b) => b.quality - a.quality);
  for (const item of ranked) {
    const language = normalizeLanguageCode(item.tag);
    if (language) return language;
  }
  return null;
}

export function getLanguageDirection(language: string): "ltr" | "rtl" {
  return languageOptions.find((item) => item.code === language)?.dir ?? "ltr";
}
