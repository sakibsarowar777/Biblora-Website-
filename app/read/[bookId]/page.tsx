"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { normalizeLanguageCode, translationLanguageOptions, type LanguageCode } from "@/lib/i18n/languages";
import { useLanguage } from "@/components/language-provider";

type Book = {
  id: string; title: string; description: string | null; author_name: string | null;
  language_code: string; page_count: number | null; allow_translation: boolean;
  rights_type: string; uploader_id: string | null;
};
type TranslatedPage = { page_number: number; source_text: string; translated_text: string };

const labels: Record<string, Record<string, string>> = {
  en: { back:"Back to library", original:"Original PDF", translation:"Read in another language", choose:"Translation language", translate:"Translate this page", translating:"Translating…", page:"Page", of:"of", previous:"Previous", next:"Next", goToPage:"Go to page", jump:"Go", invalidPage:"Enter a valid page number.", signIn:"Sign in to translate", loading:"Loading book…", unavailable:"Book is not available.", note:"Machine translation may contain mistakes. Compare important passages with the original.", rights:"Translation is not authorized for this title yet.", keyMissing:"The translation service has not been configured yet.", about:"About this book", bookmark:"Save to my library", removeBookmark:"Remove bookmark", saving:"Saving…", signInSave:"Sign in to save progress and bookmarks", progress:"Reading progress", currentPage:"Current page:", progressSaved:"Reading progress saved.", progressFailed:"Could not save reading progress. Please retry.", bookmarkFailed:"Could not update your bookmark. Please retry.", loadSavedFailed:"Could not load your saved reading data." },
  bn: { back:"লাইব্রেরিতে ফিরুন", original:"মূল PDF", translation:"অন্য ভাষায় পড়ুন", choose:"অনুবাদের ভাষা", translate:"এই পৃষ্ঠা অনুবাদ করুন", translating:"অনুবাদ হচ্ছে…", page:"পৃষ্ঠা", of:"মোট", previous:"আগের", next:"পরের", goToPage:"পৃষ্ঠায় যান", jump:"যান", invalidPage:"সঠিক পৃষ্ঠা নম্বর লিখুন।", signIn:"অনুবাদের জন্য সাইন ইন করুন", loading:"বই লোড হচ্ছে…", unavailable:"বইটি পাওয়া যাচ্ছে না।", note:"মেশিন অনুবাদে ভুল থাকতে পারে। গুরুত্বপূর্ণ অংশ মূল বইয়ের সঙ্গে মিলিয়ে নিন।", rights:"এই বইয়ের অনুবাদের অনুমতি এখনো দেওয়া হয়নি।", keyMissing:"অনুবাদ সেবা এখনো সেটআপ করা হয়নি।", about:"বইটি সম্পর্কে", bookmark:"আমার লাইব্রেরিতে রাখুন", removeBookmark:"বুকমার্ক সরান", saving:"সংরক্ষণ হচ্ছে…", signInSave:"প্রগ্রেস ও বুকমার্ক রাখতে সাইন ইন করুন", progress:"পড়ার অগ্রগতি", currentPage:"বর্তমান পৃষ্ঠা:", progressSaved:"পড়ার অগ্রগতি সংরক্ষিত হয়েছে।", progressFailed:"পড়ার অগ্রগতি সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।", bookmarkFailed:"বুকমার্ক পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।", loadSavedFailed:"সংরক্ষিত পড়ার তথ্য লোড করা যায়নি।" },
  hi: { back:"लाइब्रेरी पर लौटें", original:"मूल PDF", translation:"दूसरी भाषा में पढ़ें", choose:"अनुवाद की भाषा", translate:"इस पृष्ठ का अनुवाद करें", translating:"अनुवाद हो रहा है…", page:"पृष्ठ", of:"में से", previous:"पिछला", next:"अगला", signIn:"अनुवाद के लिए साइन इन करें", loading:"किताब लोड हो रही है…", unavailable:"किताब उपलब्ध नहीं है।", note:"मशीन अनुवाद में त्रुटियाँ हो सकती हैं। महत्वपूर्ण अंश मूल से मिलाएँ।", rights:"इस शीर्षक के अनुवाद की अनुमति नहीं है।", keyMissing:"अनुवाद सेवा अभी कॉन्फ़िगर नहीं हुई है।" },
  es: { back:"Volver a la biblioteca", original:"PDF original", translation:"Leer en otro idioma", choose:"Idioma de traducción", translate:"Traducir esta página", translating:"Traduciendo…", page:"Página", of:"de", previous:"Anterior", next:"Siguiente", signIn:"Inicia sesión para traducir", loading:"Cargando libro…", unavailable:"El libro no está disponible.", note:"La traducción automática puede contener errores. Compara los pasajes importantes con el original.", rights:"La traducción aún no está autorizada para este título.", keyMissing:"El servicio de traducción aún no está configurado." },
  fr: { back:"Retour à la bibliothèque", original:"PDF original", translation:"Lire dans une autre langue", choose:"Langue de traduction", translate:"Traduire cette page", translating:"Traduction…", page:"Page", of:"sur", previous:"Précédent", next:"Suivant", signIn:"Connectez-vous pour traduire", loading:"Chargement du livre…", unavailable:"Livre indisponible.", note:"La traduction automatique peut contenir des erreurs. Comparez les passages importants à l’original.", rights:"La traduction n’est pas encore autorisée pour ce titre.", keyMissing:"Le service de traduction n’est pas encore configuré." },
  de: { back:"Zurück zur Bibliothek", original:"Original-PDF", translation:"In einer anderen Sprache lesen", choose:"Übersetzungssprache", translate:"Diese Seite übersetzen", translating:"Übersetze…", page:"Seite", of:"von", previous:"Zurück", next:"Weiter", signIn:"Zum Übersetzen anmelden", loading:"Buch wird geladen…", unavailable:"Buch nicht verfügbar.", note:"Maschinelle Übersetzungen können Fehler enthalten. Wichtige Passagen bitte mit dem Original vergleichen.", rights:"Die Übersetzung dieses Titels ist noch nicht freigegeben.", keyMissing:"Der Übersetzungsdienst ist noch nicht eingerichtet." },

  pt: { back:"Voltar à biblioteca", original:"PDF original", translation:"Ler em outro idioma", choose:"Idioma da tradução", translate:"Traduzir esta página", translating:"Traduzindo…", page:"Página", of:"de", previous:"Anterior", next:"Próxima", signIn:"Entre para traduzir", loading:"Carregando livro…", unavailable:"Livro indisponível.", note:"A tradução automática pode conter erros. Compare trechos importantes com o original.", rights:"A tradução ainda não foi autorizada para este título.", keyMissing:"O serviço de tradução ainda não foi configurado." },
  ru: { back:"Вернуться в библиотеку", original:"Оригинальный PDF", translation:"Читать на другом языке", choose:"Язык перевода", translate:"Перевести страницу", translating:"Перевод…", page:"Страница", of:"из", previous:"Назад", next:"Далее", signIn:"Войдите, чтобы переводить", loading:"Загрузка книги…", unavailable:"Книга недоступна.", note:"Машинный перевод может содержать ошибки. Сверяйте важные фрагменты с оригиналом.", rights:"Перевод этой книги пока не разрешён.", keyMissing:"Сервис перевода ещё не настроен." },
  zh: { back:"返回图书馆", original:"原始 PDF", translation:"使用其他语言阅读", choose:"翻译语言", translate:"翻译此页", translating:"正在翻译…", page:"页", of:"共", previous:"上一页", next:"下一页", signIn:"登录后即可翻译", loading:"正在加载图书…", unavailable:"图书不可用。", note:"机器翻译可能有误。重要内容请与原文核对。", rights:"此书尚未获准翻译。", keyMissing:"翻译服务尚未配置。" },
  ja: { back:"ライブラリに戻る", original:"元のPDF", translation:"別の言語で読む", choose:"翻訳する言語", translate:"このページを翻訳", translating:"翻訳中…", page:"ページ", of:"/", previous:"前へ", next:"次へ", signIn:"翻訳するにはログイン", loading:"本を読み込み中…", unavailable:"この本は利用できません。", note:"機械翻訳には誤りが含まれる場合があります。重要な箇所は原文と比較してください。", rights:"この本の翻訳はまだ許可されていません。", keyMissing:"翻訳サービスはまだ設定されていません。" },
  ko: { back:"라이브러리로 돌아가기", original:"원본 PDF", translation:"다른 언어로 읽기", choose:"번역 언어", translate:"이 페이지 번역", translating:"번역 중…", page:"페이지", of:"/", previous:"이전", next:"다음", signIn:"번역하려면 로그인하세요", loading:"책을 불러오는 중…", unavailable:"책을 사용할 수 없습니다.", note:"기계 번역에는 오류가 있을 수 있습니다. 중요한 부분은 원문과 비교하세요.", rights:"이 책은 아직 번역이 허가되지 않았습니다.", keyMissing:"번역 서비스가 아직 설정되지 않았습니다." },
  id: { back:"Kembali ke perpustakaan", original:"PDF asli", translation:"Baca dalam bahasa lain", choose:"Bahasa terjemahan", translate:"Terjemahkan halaman ini", translating:"Menerjemahkan…", page:"Halaman", of:"dari", previous:"Sebelumnya", next:"Berikutnya", signIn:"Masuk untuk menerjemahkan", loading:"Memuat buku…", unavailable:"Buku tidak tersedia.", note:"Terjemahan mesin dapat mengandung kesalahan. Bandingkan bagian penting dengan aslinya.", rights:"Terjemahan belum diizinkan untuk judul ini.", keyMissing:"Layanan terjemahan belum dikonfigurasi." },
  tr: { back:"Kütüphaneye dön", original:"Orijinal PDF", translation:"Başka dilde oku", choose:"Çeviri dili", translate:"Bu sayfayı çevir", translating:"Çevriliyor…", page:"Sayfa", of:"/", previous:"Önceki", next:"Sonraki", signIn:"Çevirmek için giriş yapın", loading:"Kitap yükleniyor…", unavailable:"Kitap mevcut değil.", note:"Makine çevirisi hatalar içerebilir. Önemli bölümleri aslıyla karşılaştırın.", rights:"Bu başlık için çeviriye henüz izin verilmedi.", keyMissing:"Çeviri hizmeti henüz yapılandırılmadı." },
  sw: { back:"Rudi kwenye maktaba", original:"PDF ya asili", translation:"Soma kwa lugha nyingine", choose:"Lugha ya tafsiri", translate:"Tafsiri ukurasa huu", translating:"Inatafsiri…", page:"Ukurasa", of:"wa", previous:"Iliyotangulia", next:"Unaofuata", signIn:"Ingia ili kutafsiri", loading:"Inapakia kitabu…", unavailable:"Kitabu hakipatikani.", note:"Tafsiri ya mashine inaweza kuwa na makosa. Linganisha sehemu muhimu na asili.", rights:"Tafsiri ya kitabu hiki haijaidhinishwa bado.", keyMissing:"Huduma ya tafsiri haijasanidiwa bado." },
  vi: { back:"Quay lại thư viện", original:"PDF gốc", translation:"Đọc bằng ngôn ngữ khác", choose:"Ngôn ngữ dịch", translate:"Dịch trang này", translating:"Đang dịch…", page:"Trang", of:"trên", previous:"Trước", next:"Tiếp", signIn:"Đăng nhập để dịch", loading:"Đang tải sách…", unavailable:"Không tìm thấy sách.", note:"Bản dịch máy có thể có lỗi. Hãy đối chiếu nội dung quan trọng với bản gốc.", rights:"Sách này chưa được cấp quyền dịch.", keyMissing:"Dịch vụ dịch thuật chưa được cấu hình." },
  th: { back:"กลับไปห้องสมุด", original:"PDF ต้นฉบับ", translation:"อ่านในภาษาอื่น", choose:"ภาษาแปล", translate:"แปลหน้านี้", translating:"กำลังแปล…", page:"หน้า", of:"จาก", previous:"ก่อนหน้า", next:"ถัดไป", signIn:"เข้าสู่ระบบเพื่อแปล", loading:"กำลังโหลดหนังสือ…", unavailable:"ไม่พบหนังสือ", note:"คำแปลอัตโนมัติอาจมีข้อผิดพลาด โปรดเทียบข้อความสำคัญกับต้นฉบับ", rights:"ยังไม่ได้รับอนุญาตให้แปลหนังสือนี้", keyMissing:"ยังไม่ได้ตั้งค่าบริการแปล" },
  ms: { back:"Kembali ke perpustakaan", original:"PDF asal", translation:"Baca dalam bahasa lain", choose:"Bahasa terjemahan", translate:"Terjemah halaman ini", translating:"Menterjemah…", page:"Halaman", of:"daripada", previous:"Sebelumnya", next:"Seterusnya", signIn:"Log masuk untuk menterjemah", loading:"Memuatkan buku…", unavailable:"Buku tidak tersedia.", note:"Terjemahan mesin mungkin mengandungi kesilapan. Bandingkan bahagian penting dengan teks asal.", rights:"Terjemahan belum dibenarkan untuk tajuk ini.", keyMissing:"Perkhidmatan terjemahan belum dikonfigurasi." },
  fa: { back:"بازگشت به کتابخانه", original:"PDF اصلی", translation:"خواندن به زبان دیگر", choose:"زبان ترجمه", translate:"ترجمه این صفحه", translating:"در حال ترجمه…", page:"صفحه", of:"از", previous:"قبلی", next:"بعدی", signIn:"برای ترجمه وارد شوید", loading:"در حال بارگذاری کتاب…", unavailable:"کتاب در دسترس نیست.", note:"ترجمه ماشینی ممکن است خطا داشته باشد. بخش‌های مهم را با متن اصلی مقایسه کنید.", rights:"ترجمه این عنوان هنوز مجاز نشده است.", keyMissing:"سرویس ترجمه هنوز پیکربندی نشده است." },
  ar: { back:"العودة إلى المكتبة", original:"ملف PDF الأصلي", translation:"القراءة بلغة أخرى", choose:"لغة الترجمة", translate:"ترجمة هذه الصفحة", translating:"جارٍ الترجمة…", page:"الصفحة", of:"من", previous:"السابق", next:"التالي", signIn:"سجّل الدخول للترجمة", loading:"جارٍ تحميل الكتاب…", unavailable:"الكتاب غير متاح.", note:"قد تحتوي الترجمة الآلية على أخطاء. قارن المقاطع المهمة بالنص الأصلي.", rights:"لم يُسمح بترجمة هذا الكتاب بعد.", keyMissing:"لم يتم إعداد خدمة الترجمة بعد." },
};

export default function ReaderPage() {
  const params = useParams<{ bookId: string }>();
  const bookId = params.bookId;
  const supabase = useMemo(() => createClient(), []);
  const { language, setLanguage } = useLanguage();
  const t = { ...labels.en, ...(labels[language] ?? {}) };
  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageNumber, setPageNumber] = useState(1);
  const [pdfZoom, setPdfZoom] = useState("page-width");
  const pdfViewerRef = useRef<HTMLDivElement | null>(null);
  const [pageInput, setPageInput] = useState("1");
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [targetLanguage, setTargetLanguage] = useState<LanguageCode>(language);
  const [translatedPage, setTranslatedPage] = useState<TranslatedPage | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [progressReady, setProgressReady] = useState(false);
  const [progressPercent, setProgressPercent] = useState<number | null>(null);
  const [saveMessage, setSaveMessage] = useState("");

  useEffect(() => { setTargetLanguage(language); }, [language]);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase.from("books")
        .select("id,title,description,author_name,language_code,page_count,allow_translation,rights_type,uploader_id")
        .eq("id", bookId).eq("status", "approved").maybeSingle();
      if (active) { setBook(data as Book | null); setTotalPages(data?.page_count ?? null); setLoading(false); }
    })();
    return () => { active = false; };
  }, [bookId, supabase]);

  useEffect(() => {
    if (!book) return;
    let active = true;
    setProgressReady(false);

    void (async () => {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (!active) return;

      const currentUserId = authError ? null : authData.user?.id ?? null;
      setUserId(currentUserId);
      if (!currentUserId) {
        setIsBookmarked(false);
        setProgressPercent(null);
        setProgressReady(true);
        return;
      }

      const [bookmarkResult, progressResult] = await Promise.all([
        supabase.from("bookmarks").select("book_id")
          .eq("user_id", currentUserId).eq("book_id", book.id).maybeSingle(),
        supabase.from("reading_progress").select("page_number,progress_percent")
          .eq("user_id", currentUserId).eq("book_id", book.id).maybeSingle(),
      ]);
      if (!active) return;

      setIsBookmarked(Boolean(bookmarkResult.data));
      if (progressResult.data) {
        const savedPage = Number(progressResult.data.page_number);
        if (Number.isInteger(savedPage) && savedPage > 0 && (!book.page_count || savedPage <= book.page_count)) {
          setPageNumber(savedPage);
        }
        setProgressPercent(Number(progressResult.data.progress_percent) || 0);
      } else {
        setProgressPercent(0);
      }
      setProgressReady(true);
    })().catch(() => {
      if (!active) return;
      setSaveMessage(t.loadSavedFailed);
      setProgressReady(true);
    });

    return () => { active = false; };
  }, [book, supabase, t.loadSavedFailed]);

  useEffect(() => {
    if (!book || !userId || !progressReady) return;
    const calculatedPercent = totalPages
      ? Math.min(100, Math.round((pageNumber / totalPages) * 10000) / 100)
      : 0;
    const timer = window.setTimeout(async () => {
      try {
        const { error: saveError } = await supabase.from("reading_progress").upsert({
          user_id: userId,
          book_id: book.id,
          page_number: pageNumber,
          progress_percent: calculatedPercent,
          updated_at: new Date().toISOString(),
        }, { onConflict: "user_id,book_id" });
        if (saveError) {
          setSaveMessage(t.progressFailed);
        } else {
          setProgressPercent(calculatedPercent);
          setSaveMessage(t.progressSaved);
        }
      } catch {
        setSaveMessage(t.progressFailed);
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [book, pageNumber, progressReady, supabase, totalPages, t.progressFailed, t.progressSaved, userId]);

  async function toggleBookmark() {
    if (!book || !userId || bookmarkBusy) return;
    setBookmarkBusy(true);
    setSaveMessage("");
    try {
      const result = isBookmarked
        ? await supabase.from("bookmarks").delete().eq("user_id", userId).eq("book_id", book.id)
        : await supabase.from("bookmarks").insert({ user_id: userId, book_id: book.id });
      if (result.error) {
        setSaveMessage(t.bookmarkFailed);
      } else {
        setIsBookmarked(!isBookmarked);
      }
    } catch {
      setSaveMessage(t.bookmarkFailed);
    } finally {
      setBookmarkBusy(false);
    }
  }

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
        const text = data.code === "TRANSLATION_ENGINE_NOT_CONFIGURED" ? t.keyMissing
          : data.code === "TRANSLATION_NOT_AUTHORIZED" ? t.rights
          : data.error || "Translation failed.";
        throw new Error(text);
      }
      if (data.pages?.[0]) setTranslatedPage(data.pages[0] as TranslatedPage);
      if (Number.isInteger(data.totalPages) && data.totalPages > 0) setTotalPages(data.totalPages);
      if (data.translationNotice) setMessage(data.translationNotice);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Translation failed.");
    } finally { setBusy(false); }
  }, [book, pageNumber, targetLanguage, t.keyMissing, t.rights]);

  useEffect(() => { setPageInput(String(pageNumber)); setTranslatedPage(null); setError(""); setMessage(""); }, [pageNumber, targetLanguage]);

  function jumpToPage() {
    const requestedPage = Number(pageInput);
    if (!Number.isInteger(requestedPage) || requestedPage < 1 || (totalPages !== null && requestedPage > totalPages)) {
      setError(t.invalidPage);
      return;
    }
    setPageNumber(requestedPage);
  }

  if (loading) return <main className="shell reader-shell"><p className="muted">{t.loading}</p></main>;
  if (!book) return <main className="shell reader-shell"><p className="reader-error">{t.unavailable}</p><Link href="/">{t.back}</Link></main>;

  return <main className="shell reader-shell">
    <header className="reader-header">
      <div>
        <Link href="/" className="muted">← {t.back}</Link>
        <h1 className="reader-title">{book.title}</h1>
        <p className="muted">{book.author_name || "Unknown author"} · {book.language_code.toUpperCase()}</p>
        <div className="reader-personal-actions">
          {userId ? <button type="button" className="btn" disabled={bookmarkBusy} aria-pressed={isBookmarked} onClick={toggleBookmark}>
            {bookmarkBusy ? t.saving : isBookmarked ? t.removeBookmark : t.bookmark}
          </button> : <Link className="btn" href="/login">{t.signInSave}</Link>}
          {saveMessage && <span className="reader-status" role="status">{saveMessage}</span>}
        </div>
      </div>
      <label className="reader-controls"><span>{t.choose}</span><select aria-label={t.choose} value={targetLanguage} onChange={(event) => setTargetLanguage(event.target.value as LanguageCode)}>
        {translationLanguageOptions.map((item) => <option key={item.code} value={item.code}>{item.nativeName}</option>)}
      </select></label>
    </header>
    {book.description && <section className="reader-panel"><h2>{t.about}</h2><p className="reader-description">{book.description}</p></section>}
    {userId && progressReady && <section className="reader-progress" aria-label={t.progress}>
      <div className="reader-progress-heading"><span>{t.progress}</span><strong>{Math.round(progressPercent ?? 0)}%</strong></div>
      <div className="reader-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressPercent ?? 0)}>
        <span style={{ width: (progressPercent ?? 0) + "%" }} />
      </div>
      <p className="reader-status">{t.currentPage} {pageNumber}{totalPages ? " " + t.of + " " + totalPages : ""}</p>
    </section>}
    <section className="reader-panel">
      <div className="reader-viewer-heading">
        <h2>{t.original}</h2>
        <div className="reader-viewer-actions">
          <button className="btn" type="button" disabled={pageNumber <= 1} onClick={() => setPageNumber((value) => Math.max(1, value - 1))}>− Page</button>
          <span className="reader-status">{t.page} {pageNumber}{totalPages ? " " + t.of + " " + totalPages : ""}</span>
          <button className="btn" type="button" disabled={totalPages !== null && pageNumber >= totalPages} onClick={() => setPageNumber((value) => totalPages ? Math.min(totalPages, value + 1) : value + 1)}>Page +</button>
          <label className="reader-zoom-control">Zoom
            <select aria-label="PDF zoom" value={pdfZoom} onChange={(event) => setPdfZoom(event.target.value)}>
              <option value="page-width">Fit width</option><option value="page-fit">Fit page</option><option value="page-actual">Actual size</option>
              <option value="50">50%</option><option value="75">75%</option><option value="100">100%</option><option value="125">125%</option><option value="150">150%</option><option value="200">200%</option>
            </select>
          </label>
          <a className="btn" href={"/api/books/" + book.id + "/pdf"} download>Download</a>
          <a className="btn" href={"/api/books/" + book.id + "/pdf#page=" + pageNumber + "&zoom=" + pdfZoom} target="_blank" rel="noreferrer">Open PDF</a>
          <button className="btn" type="button" onClick={() => { const stage = pdfViewerRef.current; if (stage?.requestFullscreen) void stage.requestFullscreen().catch(() => setError("Fullscreen is not available in this browser.")); else setError("Fullscreen is not available in this browser."); }}>Fullscreen</button>
        </div>
      </div>
      <div ref={pdfViewerRef} className="reader-pdf-stage">
        <iframe className="pdf-frame" title={book.title} src={"/api/books/" + book.id + "/pdf#page=" + pageNumber + "&zoom=" + pdfZoom} />
      </div>
      <p className="reader-status">Use the PDF viewer's built-in search and print controls. The PDF is streamed privately and is not added to public storage.</p>
    </section>
    <section className="reader-panel">
      <h2>{t.translation}</h2>
      <div className="reader-controls">
        <button className="btn" disabled={pageNumber <= 1 || busy} onClick={() => setPageNumber((value) => Math.max(1, value - 1))}>{t.previous}</button>
        <span className="reader-status">{t.page} {pageNumber} {totalPages ? t.of + " " + totalPages : ""}</span>
        <button className="btn" disabled={busy || (totalPages !== null && pageNumber >= totalPages)} onClick={() => setPageNumber((value) => value + 1)}>{t.next}</button>
        <div className="reader-page-jump">
          <label htmlFor="reader-page-number">{t.goToPage}</label>
          <input id="reader-page-number" type="number" min={1} max={totalPages ?? undefined} inputMode="numeric" value={pageInput} disabled={busy} onChange={(event) => setPageInput(event.target.value)} />
          <button className="btn" type="button" disabled={busy} onClick={jumpToPage}>{t.jump}</button>
        </div>
        <button className="btn primary" disabled={busy || normalizeLanguageCode(targetLanguage) === normalizeLanguageCode(book.language_code)} onClick={loadTranslation}>{busy ? t.translating : t.translate}</button>
      </div>
      {!translatedPage && <p className="reader-status">{t.note}</p>}
      {error && <p className="reader-error" role="alert">{error}</p>}
      {message && <p className="reader-status">{message}</p>}
      {translatedPage && <div className="reader-pages">
        <article className="reader-page"><h3>Page {translatedPage.page_number} · Original</h3>{translatedPage.source_text}</article>
        <article className="reader-page"><h3>Page {translatedPage.page_number} · {translationLanguageOptions.find((item) => item.code === targetLanguage)?.nativeName}</h3>{translatedPage.translated_text}</article>
      </div>}
    </section>
      <style jsx>{`
      .reader-viewer-heading{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:14px}
      .reader-viewer-heading h2{margin:0}
      .reader-viewer-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .reader-zoom-control{display:flex;align-items:center;gap:6px;font-size:13px}
      .reader-zoom-control select{min-height:42px;border-radius:9px;padding:7px 10px;background:var(--panel,#fff);color:inherit;border:1px solid var(--line,#ccc)}
      .reader-pdf-stage{width:100%;overflow:hidden;border-radius:12px}
      .reader-pdf-stage:fullscreen{background:#111;padding:12px;display:flex;align-items:center;justify-content:center}
      .reader-pdf-stage:fullscreen .pdf-frame{height:calc(100vh - 24px);width:100%}
      .reader-viewer-actions .btn{min-height:42px}
      @media(max-width:640px){.reader-viewer-actions{width:100%}.reader-viewer-actions .btn{flex:1}.reader-zoom-control{flex:1}.reader-zoom-control select{flex:1}}
`}</style>
  </main>;
}
