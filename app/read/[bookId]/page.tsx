"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { languageOptions, type LanguageCode } from "@/lib/i18n/languages";
import { useLanguage } from "@/components/language-provider";

type Book = {
  id: string; title: string; description: string | null; author_name: string | null;
  language_code: string; page_count: number | null; allow_translation: boolean;
  rights_type: string; uploader_id: string | null;
};
type TranslatedPage = { page_number: number; source_text: string; translated_text: string };

const labels: Record<string, Record<string, string>> = {
  en: { back:"Back to library", original:"Original PDF", translation:"Read in another language", choose:"Translation language", translate:"Translate this page", translating:"Translating…", page:"Page", of:"of", previous:"Previous", next:"Next", signIn:"Sign in to translate", loading:"Loading book…", unavailable:"Book is not available.", note:"Machine translation may contain mistakes. Compare important passages with the original.", rights:"Translation is not authorized for this title yet.", keyMissing:"The translation service has not been configured yet." },
  bn: { back:"লাইব্রেরিতে ফিরুন", original:"মূল PDF", translation:"অন্য ভাষায় পড়ুন", choose:"অনুবাদের ভাষা", translate:"এই পৃষ্ঠা অনুবাদ করুন", translating:"অনুবাদ হচ্ছে…", page:"পৃষ্ঠা", of:"মোট", previous:"আগের", next:"পরের", signIn:"অনুবাদের জন্য সাইন ইন করুন", loading:"বই লোড হচ্ছে…", unavailable:"বইটি পাওয়া যাচ্ছে না।", note:"মেশিন অনুবাদে ভুল থাকতে পারে। গুরুত্বপূর্ণ অংশ মূল বইয়ের সঙ্গে মিলিয়ে নিন।", rights:"এই বইয়ের অনুবাদের অনুমতি এখনো দেওয়া হয়নি।", keyMissing:"অনুবাদ সেবা এখনো সেটআপ করা হয়নি।" },
  hi: { back:"लाइब्रेरी पर लौटें", original:"मूल PDF", translation:"दूसरी भाषा में पढ़ें", choose:"अनुवाद की भाषा", translate:"इस पृष्ठ का अनुवाद करें", translating:"अनुवाद हो रहा है…", page:"पृष्ठ", of:"में से", previous:"पिछला", next:"अगला", signIn:"अनुवाद के लिए साइन इन करें", loading:"किताब लोड हो रही है…", unavailable:"किताब उपलब्ध नहीं है।", note:"मशीन अनुवाद में त्रुटियाँ हो सकती हैं। महत्वपूर्ण अंश मूल से मिलाएँ।", rights:"इस शीर्षक के अनुवाद की अनुमति नहीं है।", keyMissing:"अनुवाद सेवा अभी कॉन्फ़िगर नहीं हुई है।" },
  es: { back:"Volver a la biblioteca", original:"PDF original", translation:"Leer en otro idioma", choose:"Idioma de traducción", translate:"Traducir esta página", translating:"Traduciendo…", page:"Página", of:"de", previous:"Anterior", next:"Siguiente", signIn:"Inicia sesión para traducir", loading:"Cargando libro…", unavailable:"El libro no está disponible.", note:"La traducción automática puede contener errores. Compara los pasajes importantes con el original.", rights:"La traducción aún no está autorizada para este título.", keyMissing:"El servicio de traducción aún no está configurado." },
  fr: { back:"Retour à la bibliothèque", original:"PDF original", translation:"Lire dans une autre langue", choose:"Langue de traduction", translate:"Traduire cette page", translating:"Traduction…", page:"Page", of:"sur", previous:"Précédent", next:"Suivant", signIn:"Connectez-vous pour traduire", loading:"Chargement du livre…", unavailable:"Livre indisponible.", note:"La traduction automatique peut contenir des erreurs. Comparez les passages importants à l’original.", rights:"La traduction n’est pas encore autorisée pour ce titre.", keyMissing:"Le service de traduction n’est pas encore configuré." },
  de: { back:"Zurück zur Bibliothek", original:"Original-PDF", translation:"In einer anderen Sprache lesen", choose:"Übersetzungssprache", translate:"Diese Seite übersetzen", translating:"Übersetze…", page:"Seite", of:"von", previous:"Zurück", next:"Weiter", signIn:"Zum Übersetzen anmelden", loading:"Buch wird geladen…", unavailable:"Buch nicht verfügbar.", note:"Maschinelle Übersetzungen können Fehler enthalten. Wichtige Passagen bitte mit dem Original vergleichen.", rights:"Die Übersetzung dieses Titels ist noch nicht freigegeben.", keyMissing:"Der Übersetzungsdienst ist noch nicht eingerichtet." },
};

export default function ReaderPage() {
  const params = useParams<{ bookId: string }>();
  const bookId = params.bookId;
  const supabase = useMemo(() => createClient(), []);
  const { language, setLanguage } = useLanguage();
  const t = labels[language] ?? labels.en;
  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageNumber, setPageNumber] = useState(1);
  const [targetLanguage, setTargetLanguage] = useState<LanguageCode>(language);
  const [translatedPage, setTranslatedPage] = useState<TranslatedPage | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { setTargetLanguage(language); }, [language]);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase.from("books")
        .select("id,title,description,author_name,language_code,page_count,allow_translation,rights_type,uploader_id")
        .eq("id", bookId).eq("status", "approved").maybeSingle();
      if (active) { setBook(data as Book | null); setLoading(false); }
    })();
    return () => { active = false; };
  }, [bookId, supabase]);

  const loadTranslation = useCallback(async () => {
    if (!book) return;
    setBusy(true); setError(""); setMessage(""); setTranslatedPage(null);
    try {
      const response = await fetch("/api/books/" + book.id + "/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetLanguage, pageNumber }),
      });
      const data = await response.json();
      if (!response.ok) {
        const text = data.code === "TRANSLATION_PROVIDER_NOT_CONFIGURED" ? t.keyMissing
          : data.code === "TRANSLATION_NOT_AUTHORIZED" ? t.rights
          : data.error || "Translation failed.";
        throw new Error(text);
      }
      if (data.pages?.[0]) setTranslatedPage(data.pages[0] as TranslatedPage);
      if (data.translationNotice) setMessage(data.translationNotice);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Translation failed.");
    } finally { setBusy(false); }
  }, [book, pageNumber, targetLanguage, t.keyMissing, t.rights]);

  useEffect(() => { setTranslatedPage(null); setError(""); setMessage(""); }, [pageNumber, targetLanguage]);

  if (loading) return <main className="shell reader-shell"><p className="muted">{t.loading}</p></main>;
  if (!book) return <main className="shell reader-shell"><p className="reader-error">{t.unavailable}</p><Link href="/">{t.back}</Link></main>;

  return <main className="shell reader-shell">
    <header className="reader-header">
      <div><Link href="/" className="muted">← {t.back}</Link><h1 className="reader-title">{book.title}</h1><p className="muted">{book.author_name || "Unknown author"} · {book.language_code.toUpperCase()}</p></div>
      <label className="reader-controls"><span>{t.choose}</span><select aria-label={t.choose} value={targetLanguage} onChange={(event) => setTargetLanguage(event.target.value as LanguageCode)}>
        {languageOptions.map((item) => <option key={item.code} value={item.code}>{item.nativeName}</option>)}
      </select></label>
    </header>
    <section className="reader-panel">
      <h2>{t.original}</h2>
      <iframe className="pdf-frame" title={book.title} src={"/api/books/" + book.id + "/pdf"} />
    </section>
    <section className="reader-panel">
      <h2>{t.translation}</h2>
      <div className="reader-controls">
        <button className="btn" disabled={pageNumber <= 1 || busy} onClick={() => setPageNumber((value) => Math.max(1, value - 1))}>{t.previous}</button>
        <span className="reader-status">{t.page} {pageNumber} {book.page_count ? t.of + " " + book.page_count : ""}</span>
        <button className="btn" disabled={busy || (book.page_count !== null && pageNumber >= book.page_count)} onClick={() => setPageNumber((value) => value + 1)}>{t.next}</button>
        <button className="btn primary" disabled={busy || targetLanguage === book.language_code.split("-")[0]} onClick={loadTranslation}>{busy ? t.translating : t.translate}</button>
      </div>
      {!translatedPage && <p className="reader-status">{t.note}</p>}
      {error && <p className="reader-error" role="alert">{error}</p>}
      {message && <p className="reader-status">{message}</p>}
      {translatedPage && <div className="reader-pages">
        <article className="reader-page"><h3>Page {translatedPage.page_number} · Original</h3>{translatedPage.source_text}</article>
        <article className="reader-page"><h3>Page {translatedPage.page_number} · {languageOptions.find((item) => item.code === targetLanguage)?.nativeName}</h3>{translatedPage.translated_text}</article>
      </div>}
    </section>
  </main>;
}
