"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { languageOptions, type LanguageCode } from "@/lib/i18n/languages";
import { useLanguage } from "@/components/language-provider";
import { AccountLink } from "@/components/account-link";

type Category = { id: string; slug: string; name: Record<string, string>; icon: string | null; sort_order: number };
type Book = { id: string; title: string; author_name: string | null; language_code: string; category_id: string | null; slug: string | null; cover_path: string | null; allow_translation: boolean };

type InterfaceLanguageCode = (typeof languageOptions)[number]["code"];

const copy: Record<InterfaceLanguageCode, Record<string, string>> = {
  en: { discover:"Discover", categories:"Categories", about:"About", signin:"Sign in", badge:"A WORLD OF KNOWLEDGE, WITHOUT BORDERS", lead:"Every book opens a new universe.", intro:"Explore stories, ideas, and knowledge from around the world. A growing library made for every curious mind.", search:"Search books, authors, subjects...", explore:"Explore the library", collection:"A universe of ideas", sub:"Discover books shared with permission and care.", all:"All categories", empty:"The library is growing. Check back soon for new books.", mission:"A library for everyone", missionText:"Biblora is a free, multilingual library. Books are shared only after rights and permission checks.", read:"Read book", translating:"Translation available", chooseLanguage:"Choose language", languageNote:"The interface language is suggested from your region and device. You can change it any time.", details:"Book details", myLibrary:"My library", contribute:"Share a book" },
  bn: { discover:"আবিষ্কার", categories:"বিভাগ", about:"পরিচিতি", signin:"সাইন ইন", badge:"সীমানাহীন জ্ঞানের এক পৃথিবী", lead:"প্রতিটি বই খুলে দেয় নতুন এক মহাবিশ্ব।", intro:"বিশ্বের নানা প্রান্তের গল্প, ধারণা ও জ্ঞান আবিষ্কার করুন। প্রতিটি কৌতূহলী মনের জন্য একটি সমৃদ্ধ লাইব্রেরি।", search:"বই, লেখক বা বিষয় খুঁজুন...", explore:"লাইব্রেরি ঘুরে দেখুন", collection:"ধারণার এক মহাবিশ্ব", sub:"অনুমতি ও যত্নের সঙ্গে শেয়ার করা বই আবিষ্কার করুন।", all:"সব বিভাগ", empty:"লাইব্রেরি সমৃদ্ধ হচ্ছে। নতুন বইয়ের জন্য আবার আসুন।", mission:"সবার জন্য একটি লাইব্রেরি", missionText:"বিবলোরার বইগুলো অধিকার ও অনুমতি যাচাইয়ের পর প্রকাশ করা হয়।", read:"বই পড়ুন", translating:"অনুবাদ সুবিধা", chooseLanguage:"ভাষা নির্বাচন", languageNote:"আপনার অঞ্চল ও ডিভাইস অনুযায়ী ভাষা সাজেস্ট করা হয়েছে। যেকোনো সময় বদলাতে পারবেন।", details:"বইয়ের বিস্তারিত", myLibrary:"আমার লাইব্রেরি", contribute:"বই জমা দিন" },
  hi: { discover:"खोजें", categories:"श्रेणियाँ", about:"परिचय", signin:"साइन इन", badge:"सीमाओं से परे ज्ञान की दुनिया", lead:"हर किताब एक नया ब्रह्मांड खोलती है।", intro:"दुनिया भर की कहानियाँ, विचार और ज्ञान खोजें।", search:"किताबें, लेखक, विषय खोजें...", explore:"लाइब्रेरी देखें", collection:"विचारों का संसार", sub:"अनुमति के साथ साझा की गई किताबें खोजें।", all:"सभी श्रेणियाँ", empty:"लाइब्रेरी बढ़ रही है। जल्द फिर आएँ।", mission:"सभी के लिए लाइब्रेरी", missionText:"किताबें अधिकार और अनुमति की जाँच के बाद ही साझा होती हैं।", read:"किताब पढ़ें", translating:"अनुवाद उपलब्ध", chooseLanguage:"भाषा चुनें", languageNote:"भाषा आपके क्षेत्र और डिवाइस के आधार पर सुझाई गई है।" },
  ur: { discover:"دریافت", categories:"زمرے", about:"تعارف", signin:"سائن اِن", badge:"سرحدوں سے آزاد علم کی دنیا", lead:"ہر کتاب ایک نئی کائنات کھولتی ہے۔", intro:"دنیا بھر کی کہانیاں، خیالات اور علم دریافت کریں۔", search:"کتابیں، مصنفین، موضوعات تلاش کریں...", explore:"لائبریری دیکھیں", collection:"خیالات کی دنیا", sub:"اجازت کے ساتھ شیئر کی گئی کتابیں دریافت کریں۔", all:"تمام زمرے", empty:"لائبریری بڑھ رہی ہے۔ جلد واپس آئیں۔", mission:"سب کے لیے لائبریری", missionText:"کتابیں حقوق اور اجازت کی جانچ کے بعد شائع ہوتی ہیں۔", read:"کتاب پڑھیں", translating:"ترجمہ دستیاب", chooseLanguage:"زبان منتخب کریں", languageNote:"زبان آپ کے علاقے اور ڈیوائس سے تجویز کی گئی ہے۔" },
  ar: { discover:"اكتشف", categories:"الفئات", about:"حول", signin:"تسجيل الدخول", badge:"عالم من المعرفة بلا حدود", lead:"كل كتاب يفتح عالماً جديداً.", intro:"اكتشف القصص والأفكار والمعرفة من جميع أنحاء العالم.", search:"ابحث عن الكتب والمؤلفين والموضوعات...", explore:"استكشف المكتبة", collection:"عالم من الأفكار", sub:"اكتشف الكتب المشتركة بإذن.", all:"كل الفئات", empty:"المكتبة تنمو. عُد قريباً.", mission:"مكتبة للجميع", missionText:"لا تُنشر الكتب إلا بعد مراجعة الحقوق والأذونات.", read:"اقرأ الكتاب", translating:"الترجمة متاحة", chooseLanguage:"اختر اللغة", languageNote:"تم اقتراح اللغة حسب منطقتك وجهازك." },
  es: { discover:"Descubrir", categories:"Categorías", about:"Acerca de", signin:"Entrar", badge:"UN MUNDO DE CONOCIMIENTO SIN FRONTERAS", lead:"Cada libro abre un universo nuevo.", intro:"Explora historias, ideas y conocimientos de todo el mundo.", search:"Buscar libros, autores y temas...", explore:"Explorar la biblioteca", collection:"Un universo de ideas", sub:"Descubre libros compartidos con permiso.", all:"Todas las categorías", empty:"La biblioteca está creciendo. Vuelve pronto.", mission:"Una biblioteca para todos", missionText:"Los libros se publican solo después de verificar los derechos y permisos.", read:"Leer libro", translating:"Traducción disponible", chooseLanguage:"Elegir idioma", languageNote:"El idioma se sugiere según tu región y dispositivo." },
  fr: { discover:"Découvrir", categories:"Catégories", about:"À propos", signin:"Connexion", badge:"UN MONDE DE SAVOIR SANS FRONTIÈRES", lead:"Chaque livre ouvre un nouvel univers.", intro:"Explorez des histoires, des idées et des connaissances du monde entier.", search:"Rechercher des livres, auteurs, sujets...", explore:"Explorer la bibliothèque", collection:"Un univers d’idées", sub:"Découvrez des livres partagés avec autorisation.", all:"Toutes les catégories", empty:"La bibliothèque grandit. Revenez bientôt.", mission:"Une bibliothèque pour tous", missionText:"Les livres sont publiés après vérification des droits et autorisations.", read:"Lire le livre", translating:"Traduction disponible", chooseLanguage:"Choisir la langue", languageNote:"La langue est suggérée selon votre région et appareil." },
  pt: { discover:"Descobrir", categories:"Categorias", about:"Sobre", signin:"Entrar", badge:"UM MUNDO DE CONHECIMENTO SEM FRONTEIRAS", lead:"Cada livro abre um novo universo.", intro:"Explore histórias, ideias e conhecimento de todo o mundo.", search:"Buscar livros, autores e assuntos...", explore:"Explorar a biblioteca", collection:"Um universo de ideias", sub:"Descubra livros compartilhados com permissão.", all:"Todas as categorias", empty:"A biblioteca está crescendo. Volte em breve.", mission:"Uma biblioteca para todos", missionText:"Os livros são publicados após a verificação de direitos e permissões.", read:"Ler livro", translating:"Tradução disponível", chooseLanguage:"Escolher idioma", languageNote:"O idioma é sugerido pela sua região e dispositivo." },
  de: { discover:"Entdecken", categories:"Kategorien", about:"Über uns", signin:"Anmelden", badge:"EINE WELT DES WISSENS OHNE GRENZEN", lead:"Jedes Buch öffnet ein neues Universum.", intro:"Entdecke Geschichten, Ideen und Wissen aus aller Welt.", search:"Bücher, Autoren, Themen suchen...", explore:"Bibliothek entdecken", collection:"Ein Universum voller Ideen", sub:"Entdecke Bücher, die mit Erlaubnis geteilt werden.", all:"Alle Kategorien", empty:"Die Bibliothek wächst. Schau bald wieder vorbei.", mission:"Eine Bibliothek für alle", missionText:"Bücher werden erst nach Prüfung der Rechte und Genehmigungen veröffentlicht.", read:"Buch lesen", translating:"Übersetzung verfügbar", chooseLanguage:"Sprache wählen", languageNote:"Die Sprache wird anhand deiner Region und deines Geräts vorgeschlagen." },
  ru: { discover:"Открыть", categories:"Категории", about:"О проекте", signin:"Войти", badge:"МИР ЗНАНИЙ БЕЗ ГРАНИЦ", lead:"Каждая книга открывает новую вселенную.", intro:"Откройте истории, идеи и знания со всего мира.", search:"Поиск книг, авторов и тем...", explore:"Открыть библиотеку", collection:"Вселенная идей", sub:"Находите книги, опубликованные с разрешения.", all:"Все категории", empty:"Библиотека пополняется. Загляните позже.", mission:"Библиотека для всех", missionText:"Книги публикуются только после проверки прав и разрешений.", read:"Читать книгу", translating:"Перевод доступен", chooseLanguage:"Выбрать язык", languageNote:"Язык предложен с учётом региона и устройства." },
  zh: { discover:"探索", categories:"分类", about:"关于", signin:"登录", badge:"无国界的知识世界", lead:"每本书都开启一个新宇宙。", intro:"探索来自世界各地的故事、思想和知识。", search:"搜索书籍、作者和主题...", explore:"探索图书馆", collection:"思想的宇宙", sub:"发现经授权分享的书籍。", all:"所有分类", empty:"图书馆正在不断丰富，请稍后再来。", mission:"属于每个人的图书馆", missionText:"书籍经过版权和授权审核后才会发布。", read:"阅读书籍", translating:"可翻译", chooseLanguage:"选择语言", languageNote:"根据您的地区和设备推荐语言。" },
  ja: { discover:"見つける", categories:"カテゴリー", about:"概要", signin:"ログイン", badge:"国境のない知識の世界", lead:"一冊の本が新しい宇宙を開く。", intro:"世界中の物語、アイデア、知識を発見しましょう。", search:"本・著者・テーマを検索...", explore:"ライブラリを見る", collection:"アイデアの宇宙", sub:"許可を得て共有された本を見つけましょう。", all:"すべてのカテゴリー", empty:"ライブラリは成長中です。またお越しください。", mission:"みんなの図書館", missionText:"権利と許可を確認した本のみを公開します。", read:"本を読む", translating:"翻訳できます", chooseLanguage:"言語を選択", languageNote:"地域と端末に基づいて言語を提案します。" },
  ko: { discover:"탐색", categories:"카테고리", about:"소개", signin:"로그인", badge:"경계 없는 지식의 세계", lead:"모든 책은 새로운 우주를 엽니다.", intro:"전 세계의 이야기와 아이디어, 지식을 만나보세요.", search:"책, 저자, 주제 검색...", explore:"도서관 둘러보기", collection:"아이디어의 우주", sub:"허가를 받아 공유된 책을 찾아보세요.", all:"전체 카테고리", empty:"도서관을 채우고 있습니다. 곧 다시 방문해 주세요.", mission:"모두를 위한 도서관", missionText:"권리와 허가를 확인한 책만 게시합니다.", read:"책 읽기", translating:"번역 가능", chooseLanguage:"언어 선택", languageNote:"지역과 기기 설정에 따라 언어를 추천합니다." },
  id: { discover:"Jelajahi", categories:"Kategori", about:"Tentang", signin:"Masuk", badge:"DUNIA PENGETAHUAN TANPA BATAS", lead:"Setiap buku membuka semesta baru.", intro:"Jelajahi kisah, ide, dan pengetahuan dari seluruh dunia.", search:"Cari buku, penulis, topik...", explore:"Jelajahi perpustakaan", collection:"Semesta gagasan", sub:"Temukan buku yang dibagikan dengan izin.", all:"Semua kategori", empty:"Perpustakaan terus berkembang. Kunjungi lagi nanti.", mission:"Perpustakaan untuk semua", missionText:"Buku diterbitkan setelah hak dan izin diperiksa.", read:"Baca buku", translating:"Terjemahan tersedia", chooseLanguage:"Pilih bahasa", languageNote:"Bahasa disarankan berdasarkan wilayah dan perangkat Anda." },
  tr: { discover:"Keşfet", categories:"Kategoriler", about:"Hakkında", signin:"Giriş yap", badge:"SINIRSIZ BİR BİLGİ DÜNYASI", lead:"Her kitap yeni bir evren açar.", intro:"Dünyanın her yerinden hikâyeleri, fikirleri ve bilgileri keşfedin.", search:"Kitap, yazar, konu ara...", explore:"Kütüphaneyi keşfet", collection:"Fikirler evreni", sub:"İzinle paylaşılan kitapları keşfedin.", all:"Tüm kategoriler", empty:"Kütüphane büyüyor. Yakında tekrar gelin.", mission:"Herkes için bir kütüphane", missionText:"Kitaplar yalnızca haklar ve izinler kontrol edildikten sonra yayımlanır.", read:"Kitabı oku", translating:"Çeviri mevcut", chooseLanguage:"Dil seç", languageNote:"Dil, bölgeniz ve cihazınıza göre önerilir." },
  sw: { discover:"Gundua", categories:"Kategoria", about:"Kuhusu", signin:"Ingia", badge:"ULIMWENGU WA maarifa BILA MIPAKA", lead:"Kila kitabu hufungua ulimwengu mpya.", intro:"Gundua hadithi, mawazo na maarifa kutoka duniani kote.", search:"Tafuta vitabu, waandishi, mada...", explore:"Chunguza maktaba", collection:"Ulimwengu wa mawazo", sub:"Gundua vitabu vilivyoshirikiwa kwa ruhusa.", all:"Kategoria zote", empty:"Maktaba inakua. Rudi tena hivi karibuni.", mission:"Maktaba kwa kila mtu", missionText:"Vitabu huchapishwa baada ya haki na ruhusa kuthibitishwa.", read:"Soma kitabu", translating:"Tafsiri inapatikana", chooseLanguage:"Chagua lugha", languageNote:"Lugha inapendekezwa kulingana na eneo na kifaa chako." },
  vi: { discover:"Khám phá", categories:"Danh mục", about:"Giới thiệu", signin:"Đăng nhập", badge:"THẾ GIỚI TRI THỨC KHÔNG BIÊN GIỚI", lead:"Mỗi cuốn sách mở ra một vũ trụ mới.", intro:"Khám phá câu chuyện, ý tưởng và tri thức từ khắp nơi trên thế giới.", search:"Tìm sách, tác giả, chủ đề...", explore:"Khám phá thư viện", collection:"Vũ trụ ý tưởng", sub:"Khám phá sách được chia sẻ hợp pháp.", all:"Tất cả danh mục", empty:"Thư viện đang phát triển. Hãy quay lại sau.", mission:"Thư viện dành cho mọi người", missionText:"Sách chỉ được xuất bản sau khi kiểm tra quyền và giấy phép.", read:"Đọc sách", translating:"Có bản dịch", chooseLanguage:"Chọn ngôn ngữ", languageNote:"Ngôn ngữ được đề xuất theo khu vực và thiết bị." },
  th: { discover:"ค้นพบ", categories:"หมวดหมู่", about:"เกี่ยวกับ", signin:"เข้าสู่ระบบ", badge:"โลกแห่งความรู้ไร้พรมแดน", lead:"หนังสือทุกเล่มเปิดจักรวาลใหม่", intro:"ค้นพบเรื่องราว แนวคิด และความรู้จากทั่วโลก", search:"ค้นหาหนังสือ ผู้เขียน หัวข้อ...", explore:"สำรวจห้องสมุด", collection:"จักรวาลแห่งแนวคิด", sub:"ค้นพบหนังสือที่แบ่งปันอย่างได้รับอนุญาต", all:"ทุกหมวดหมู่", empty:"ห้องสมุดกำลังเติบโต โปรดกลับมาใหม่", mission:"ห้องสมุดสำหรับทุกคน", missionText:"เผยแพร่หนังสือหลังตรวจสอบสิทธิ์และการอนุญาตแล้ว", read:"อ่านหนังสือ", translating:"มีบริการแปล", chooseLanguage:"เลือกภาษา", languageNote:"แนะนำภาษาตามภูมิภาคและอุปกรณ์ของคุณ" },
  ms: { discover:"Terokai", categories:"Kategori", about:"Tentang", signin:"Log masuk", badge:"DUNIA ILMU TANPA SEMPADAN", lead:"Setiap buku membuka alam baharu.", intro:"Terokai cerita, idea dan ilmu dari seluruh dunia.", search:"Cari buku, penulis, topik...", explore:"Terokai perpustakaan", collection:"Alam idea", sub:"Temui buku yang dikongsi dengan kebenaran.", all:"Semua kategori", empty:"Perpustakaan sedang berkembang. Kembali lagi nanti.", mission:"Perpustakaan untuk semua", missionText:"Buku diterbitkan selepas hak dan kebenaran disemak.", read:"Baca buku", translating:"Terjemahan tersedia", chooseLanguage:"Pilih bahasa", languageNote:"Bahasa dicadangkan mengikut rantau dan peranti anda." },
  fa: { discover:"کشف", categories:"دسته‌بندی‌ها", about:"درباره", signin:"ورود", badge:"جهانی از دانش بدون مرز", lead:"هر کتاب دریچه‌ای به جهانی تازه است.", intro:"داستان‌ها، ایده‌ها و دانش سراسر جهان را کشف کنید.", search:"جست‌وجوی کتاب، نویسنده، موضوع...", explore:"کاوش در کتابخانه", collection:"جهانی از ایده‌ها", sub:"کتاب‌هایی را بیابید که با مجوز به اشتراک گذاشته شده‌اند.", all:"همه دسته‌بندی‌ها", empty:"کتابخانه در حال گسترش است. بعداً بازگردید.", mission:"کتابخانه‌ای برای همه", missionText:"کتاب‌ها پس از بررسی حقوق و مجوز منتشر می‌شوند.", read:"خواندن کتاب", translating:"ترجمه موجود است", chooseLanguage:"انتخاب زبان", languageNote:"زبان بر اساس منطقه و دستگاه شما پیشنهاد می‌شود." },
};

export default function Home() {
  const { language, setLanguage } = useLanguage();
  const [categories, setCategories] = useState<Category[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("all");
  const [languageFilter, setLanguageFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [page, setPage] = useState(0);
  const [totalBooks, setTotalBooks] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const t = { ...copy.en, ...(copy[language as InterfaceLanguageCode] ?? {}) };
  const supabase = useMemo(() => createClient(), []);
  const pageSize = 24;

  useEffect(() => {
    let active = true;
    supabase.from("categories").select("id,slug,name,icon,sort_order").order("sort_order")
      .then(({ data, error }) => {
        if (!active) return;
        if (!error) setCategories((data ?? []) as Category[]);
      });
    return () => { active = false; };
  }, [supabase]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    const timer = window.setTimeout(async () => {
      let request = supabase
        .from("books")
        .select("id,title,author_name,language_code,category_id,slug,cover_path,allow_translation", { count: "exact" })
        .eq("status", "approved");

      if (selected !== "all") request = request.eq("category_id", selected);
      if (languageFilter !== "all") request = request.eq("language_code", languageFilter);

      const term = query.trim().replace(/[,%()"\\]/g, " ").replace(/[%_]/g, " ").trim();
      if (term) request = request.or(`title.ilike.%${term}%,author_name.ilike.%${term}%`);

      const ascending = sortBy === "oldest" || sortBy === "title";
      const orderColumn = sortBy === "title" ? "title" : "created_at";
      const { data, error, count } = await request
        .order(orderColumn, { ascending })
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (!active) return;
      if (error) {
        setBooks([]);
        setTotalBooks(0);
        setLoadError(language === "bn" ? "বই লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।" : "Books could not be loaded. Check your connection and try again.");
      } else {
        setBooks((data ?? []) as Book[]);
        setTotalBooks(count ?? 0);
      }
      setLoading(false);
    }, query.trim() ? 250 : 0);

    return () => { active = false; window.clearTimeout(timer); };
  }, [supabase, selected, languageFilter, sortBy, page, query, language, reloadKey]);

  const visible = books;
  const catalogueText = language === "bn"
    ? { language: "বইয়ের ভাষা", allLanguages: "সব ভাষা", sort: "সাজান", newest: "নতুন আগে", oldest: "পুরোনো আগে", title: "নাম অনুযায়ী", previous: "আগের পৃষ্ঠা", next: "পরের পৃষ্ঠা", page: "পৃষ্ঠা", retry: "আবার চেষ্টা করুন", results: "টি বই পাওয়া গেছে" }
    : { language: "Book language", allLanguages: "All languages", sort: "Sort by", newest: "Newest first", oldest: "Oldest first", title: "Title A–Z", previous: "Previous", next: "Next", page: "Page", retry: "Retry", results: "books found" };

  return <main><div className="shell">
    <header className="top">
      <Link href="/" className="brand">biblora<span>.</span></Link>
      <nav className="nav"><a href="#discover">{t.discover}</a><a href="#categories">{t.categories}</a><a href="#about">{t.about}</a><Link href="/submit">{t.contribute}</Link><Link href="/studio">PDF Studio</Link></nav>
      <div className="actions">
        <label className="sr-only" htmlFor="language-select">{t.chooseLanguage}</label>
        <select id="language-select" className="language-select" value={language} onChange={(event) => setLanguage(event.target.value as LanguageCode)}>
          {languageOptions.map((item) => <option key={item.code} value={item.code}>{item.nativeName}</option>)}
        </select>
        <AccountLink signedInLabel={t.myLibrary} signedOutLabel={t.signin} />
      </div>
    </header>
    <section className="hero universe-hero">
      <div className="hero-copy">
        <div className="eyebrow"><span className="signal-dot" />{t.badge}</div><h1>{t.lead}</h1><p>{t.intro}</p>
        <div className="search"><input aria-label={t.search} value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder={t.search}/><a className="btn primary" href="#discover">{t.explore}<span aria-hidden="true"> ↗</span></a></div>
        <p className="locale-note">{t.languageNote}</p>
      </div>
      <div className="universe-art" aria-hidden="true">
        <div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit orbit-three" />
        <div className="portal-core"><span> B </span></div>
        <div className="floating-book book-one" /><div className="floating-book book-two" /><div className="floating-book book-three" />
        <span className="star star-a">✦</span><span className="star star-b">✧</span><span className="star star-c">✦</span>
        <span className="orbit-caption">THE INFINITE ARCHIVE · EST. EVERYWHERE</span>
      </div>
      <div className="hero-index"><span>01 / 04</span><span>ENTER THE UNKNOWN</span><span className="index-line" /></div>
    </section>
    <section className="section world-section" id="categories"><div className="section-kicker">01 — CHOOSE A REALM</div><h2>{t.categories}</h2><p className="world-intro">A different atmosphere behind every doorway. Follow your curiosity.</p><div className="grid">
      <button className={"tile" + (selected === "all" ? " selected" : "")} onClick={() => { setSelected("all"); setPage(0); }}><small>✦</small><h3>{t.all}</h3></button>
      {categories.map((category) => <button className={"tile" + (selected === category.id ? " selected" : "")} key={category.id} onClick={() => { setSelected(category.id); setPage(0); }}><small>{category.icon || "✧"}</small><h3>{category.name?.[language] || category.name?.en || category.slug}</h3></button>)}
    </div></section>
    <section className="section archive-section" id="discover"><div className="section-kicker">02 — THE LIVING ARCHIVE</div><div className="archive-heading"><div><div className="eyebrow">{t.collection}</div><h2>{t.explore}</h2><p className="muted">{t.sub}</p></div><div className="archive-stamp">BIBLORA<br/><span>OPEN WORLDS</span></div></div>
      <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"center",margin:"18px 0"}}>
        <label style={{display:"grid",gap:5,fontSize:13}}>{catalogueText.language}
          <select value={languageFilter} onChange={(event) => { setLanguageFilter(event.target.value); setPage(0); }} style={{minHeight:42,padding:"8px 12px",borderRadius:10,background:"#111a31",color:"#fff",border:"1px solid #ffffff30"}}>
            <option value="all">{catalogueText.allLanguages}</option>
            {languageOptions.map((item) => <option key={item.code} value={item.code}>{item.nativeName}</option>)}
          </select>
        </label>
        <label style={{display:"grid",gap:5,fontSize:13}}>{catalogueText.sort}
          <select value={sortBy} onChange={(event) => { setSortBy(event.target.value); setPage(0); }} style={{minHeight:42,padding:"8px 12px",borderRadius:10,background:"#111a31",color:"#fff",border:"1px solid #ffffff30"}}>
            <option value="newest">{catalogueText.newest}</option><option value="oldest">{catalogueText.oldest}</option><option value="title">{catalogueText.title}</option>
          </select>
        </label>
        <span className="muted" style={{alignSelf:"end",fontSize:13}}>{totalBooks} {catalogueText.results}</span>
      </div>
      {loading ? <p className="muted">Loading…</p> : loadError ? <div role="alert" className="muted"><p>{loadError}</p><button className="btn primary" onClick={() => setReloadKey((current) => current + 1)}>{catalogueText.retry}</button></div> : <div className="books">{visible.map((book) => {
        const coverUrl = book.cover_path ? supabase.storage.from("book-covers").getPublicUrl(book.cover_path).data.publicUrl : "";
        return <article className="book" key={book.id}>
          {coverUrl ? <img className="book-card-cover" src={coverUrl} alt={book.title + " cover"} loading="lazy" /> : <div className="book-card-cover book-card-cover-placeholder" aria-hidden="true"><span>Biblora</span><strong>{book.language_code.toUpperCase()}</strong></div>}
          <small>{book.language_code.toUpperCase()}</small><h3>{book.title}</h3><p className="muted">{book.author_name || "Unknown author"}</p>
          {book.allow_translation && <p className="translation-chip">{t.translating}</p>}
          <div className="book-action-row"><Link className="btn book-details" href={"/books/" + book.id}>{t.details}</Link><Link className="btn primary book-read" href={"/read/" + book.id}>{t.read}</Link></div>
        </article>;
      })}</div>}
      {!loading && !loadError && visible.length === 0 && <p className="muted">{t.empty}</p>}
      {!loading && !loadError && totalBooks > pageSize && <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:16,marginTop:24}}>
        <button className="btn" disabled={page === 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>{catalogueText.previous}</button>
        <span className="muted">{catalogueText.page} {page + 1} / {Math.ceil(totalBooks / pageSize)}</span>
        <button className="btn" disabled={(page + 1) * pageSize >= totalBooks} onClick={() => setPage((current) => current + 1)}>{catalogueText.next}</button>
      </div>}
    </section>
    <section className="section mission-world" id="about"><div className="mission-mark">∞</div><div><div className="section-kicker">03 — WHY THIS WORLD EXISTS</div><h2>{t.mission}</h2><p className="muted">{t.missionText}</p></div><div className="mission-coordinate">KNOWLEDGE HAS<br/>NO FINAL FRONTIER</div></section>
    <footer className="footer">Biblora · One World. Endless Books.</footer>
  </div></main>;
}
