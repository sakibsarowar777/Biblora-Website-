"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/components/language-provider";

type Book = {
  id: string;
  title: string;
  description: string | null;
  author_name: string | null;
  publisher_name: string | null;
  language_code: string;
  country_code: string | null;
  category_id: string | null;
  cover_path: string | null;
  page_count: number | null;
  file_size_bytes: number | null;
  isbn: string | null;
  rights_type: string;
  rights_declaration: string | null;
  allow_translation: boolean;
  allow_download: boolean;
  created_at: string;
};
type Category = { name: Record<string, string>; slug: string };

const labels = {
  en: {
    back: "Back to library", loading: "Loading book details…", unavailable: "This book is not available.",
    retry: "Try again", read: "Read book", download: "Download PDF", about: "About this book", details: "Book details",
    author: "Author", publisher: "Publisher", language: "Language", country: "Country/region",
    category: "Category", pages: "Pages", fileSize: "File size", isbn: "ISBN",
    rights: "Rights category", declaration: "Rights declaration", translation: "Translation",
    translationEnabled: "Translation is authorized", translationDisabled: "Translation is not enabled",
    published: "Added to Biblora",
    unknown: "Not provided", readNote: "Open the private PDF reader. Sign in to save bookmarks and reading progress.",
  },
  bn: {
    back: "লাইব্রেরিতে ফিরুন", loading: "বইয়ের তথ্য লোড হচ্ছে…", unavailable: "বইটি পাওয়া যাচ্ছে না।",
    retry: "আবার চেষ্টা করুন", read: "বই পড়ুন", download: "PDF ডাউনলোড", about: "বইটি সম্পর্কে", details: "বইয়ের তথ্য",
    author: "লেখক", publisher: "প্রকাশক", language: "ভাষা", country: "দেশ/অঞ্চল",
    category: "বিভাগ", pages: "পৃষ্ঠা সংখ্যা", fileSize: "ফাইলের আকার", isbn: "ISBN",
    rights: "অধিকারের ধরন", declaration: "অধিকারসংক্রান্ত ঘোষণা", translation: "অনুবাদ",
    translationEnabled: "অনুবাদের অনুমতি আছে", translationDisabled: "অনুবাদের অনুমতি নেই",
    published: "Biblora-তে যুক্ত হয়েছে",
    unknown: "তথ্য দেওয়া হয়নি", readNote: "প্রাইভেট PDF রিডার খুলুন। বুকমার্ক ও পড়ার অগ্রগতি রাখতে সাইন ইন করুন।",
  },
};

const rightsLabels: Record<string, string> = {
  public_domain: "Public domain",
  creative_commons: "Creative Commons",
  authorized: "Authorized",
  original_work: "Original work",
};

function formatFileSize(bytes: number | null) {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes < 1024) return bytes + " B";
  const units = ["KB", "MB", "GB"];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return size.toFixed(size >= 10 ? 1 : 2) + " " + units[unit];
}

export default function BookDetailsPage() {
  const params = useParams<{ bookId: string }>();
  const bookId = params.bookId;
  const supabase = useMemo(() => createClient(), []);
  const { language } = useLanguage();
  const t = { ...labels.en, ...(labels[language as keyof typeof labels] ?? {}) };
  const [book, setBook] = useState<Book | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);

    void (async () => {
      try {
        const { data, error } = await supabase.from("books")
          .select("id,title,description,author_name,publisher_name,language_code,country_code,category_id,cover_path,page_count,file_size_bytes,isbn,rights_type,rights_declaration,allow_translation,allow_download,created_at")
          .eq("id", bookId)
          .eq("status", "approved")
          .maybeSingle();

        if (error || !data) {
          if (active) {
            setBook(null);
            setCategory(null);
            setLoadError(true);
            setLoading(false);
          }
          return;
        }

        let nextCategory: Category | null = null;
        if (data.category_id) {
          const { data: categoryData } = await supabase.from("categories")
            .select("name,slug")
            .eq("id", data.category_id)
            .maybeSingle();
          nextCategory = (categoryData as Category | null) ?? null;
        }

        if (!active) return;
        setBook(data as Book);
        setCategory(nextCategory);
        setLoading(false);
      } catch {
        if (!active) return;
        setBook(null);
        setCategory(null);
        setLoadError(true);
        setLoading(false);
      }
    })();

    return () => { active = false; };
  }, [bookId, reloadKey, supabase]);

  const categoryName = category?.name?.[language]
    || category?.name?.en
    || (category?.name ? Object.values(category.name)[0] : null)
    || null;

  if (loading) {
    return <main className="shell book-detail-shell"><p className="muted">{t.loading}</p></main>;
  }

  if (loadError || !book) {
    return <main className="shell book-detail-shell">
      <Link href="/" className="muted">← {t.back}</Link>
      <section className="reader-panel">
        <p className="reader-error" role="alert">{t.unavailable}</p>
        <button type="button" className="btn primary" onClick={() => setReloadKey((value) => value + 1)}>{t.retry}</button>
      </section>
    </main>;
  }

  const metadata = [
    [t.author, book.author_name],
    [t.publisher, book.publisher_name],
    [t.language, book.language_code.toUpperCase()],
    [t.country, book.country_code?.toUpperCase() ?? null],
    [t.category, categoryName],
    [t.pages, book.page_count ? String(book.page_count) : null],
    [t.fileSize, formatFileSize(book.file_size_bytes)],
    [t.isbn, book.isbn],
    [t.rights, rightsLabels[book.rights_type] ?? book.rights_type],
    [t.translation, book.allow_translation ? t.translationEnabled : t.translationDisabled],
  ].filter((item): item is [string, string] => typeof item[1] === "string" && item[1].length > 0);

  return <main className="shell book-detail-shell">
    <header className="reader-header book-detail-header">
      <div>
        <Link href="/" className="muted">← {t.back}</Link>
        <p className="eyebrow">BIBLORA · BOOK DETAILS</p>
        <h1 className="reader-title">{book.title}</h1>
        <p className="muted">{book.author_name || t.unknown}</p>
      </div>
      <div className="book-detail-actions">
        <Link className="btn primary" href={"/read/" + book.id}>{t.read}</Link>
        {book.allow_download && <a className="btn book-details" href={"/api/books/" + book.id + "/pdf?download=1"}>{t.download}</a>}
      </div>
    </header>

    <section className="book-detail-layout">
      <aside className="book-cover-placeholder" aria-label={book.title + " cover"}>
        {book.cover_path
          ? <img src={supabase.storage.from("book-covers").getPublicUrl(book.cover_path).data.publicUrl} alt={book.title + " cover"} />
          : <><span>Biblora</span><strong>{book.language_code.toUpperCase()}</strong></>}
      </aside>
      <div className="book-detail-content">
        <section className="reader-panel">
          <h2>{t.about}</h2>
          <p className="reader-description">{book.description || t.unknown}</p>
          {book.rights_declaration && <div className="book-rights-note"><strong>{t.declaration}:</strong> {book.rights_declaration}</div>}
        </section>
        <section className="reader-panel">
          <h2>{t.details}</h2>
          <dl className="book-metadata">
            {metadata.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </section>
      </div>
    </section>

    <p className="reader-status book-detail-note">{t.readNote}</p>
    <Link className="btn primary" href={"/read/" + book.id}>{t.read}</Link>
  </main>;
}
