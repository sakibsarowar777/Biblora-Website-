"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/components/language-provider";

type BookSummary = {
  id: string;
  title: string;
  author_name: string | null;
  language_code: string;
  page_count: number | null;
  status: string;
};
type BookmarkRow = { created_at: string; books: BookSummary | null };
type ProgressRow = {
  page_number: number;
  progress_percent: number;
  updated_at: string;
  books: BookSummary | null;
};

const labels = {
  en: {
    title: "My library", subtitle: "Your saved books and reading journey, together in one place.",
    back: "Back to Biblora", saved: "Saved books", continue: "Continue reading",
    search: "Search your books…", read: "Read book", resume: "Continue",
    remove: "Remove bookmark", details: "Details", removing: "Removing…", noSaved: "No saved books yet.",
    noProgress: "Your reading progress will appear here after you open a book.",
    emptySearch: "No books match this search.", signOut: "Sign out", signingOut: "Signing out…",
    loading: "Loading your library…", loginRequired: "Sign in to view your personal library.",
    loadError: "Your library could not be loaded. Please retry.", retry: "Retry",
    removeFailed: "Could not remove this bookmark. Please retry.",
    signOutFailed: "Sign out failed. Please try again.", page: "Page",
    of: "of", savedOn: "Saved", lastRead: "Last read", account: "Signed in as",
    password: "Change password", settings: "Account settings", percent: "complete",
  },
  bn: {
    title: "আমার লাইব্রেরি", subtitle: "আপনার সংরক্ষিত বই ও পড়ার অগ্রগতি এক জায়গায়।",
    back: "বিবলোরায় ফিরুন", saved: "সংরক্ষিত বই", continue: "আবার পড়ুন",
    search: "আপনার বই খুঁজুন…", read: "বই পড়ুন", resume: "পড়া চালিয়ে যান",
    remove: "বুকমার্ক সরান", details: "বিস্তারিত", removing: "সরানো হচ্ছে…", noSaved: "এখনো কোনো বই সংরক্ষণ করেননি।",
    noProgress: "কোনো বই পড়া শুরু করলে এখানে অগ্রগতি দেখা যাবে।",
    emptySearch: "এই অনুসন্ধানে কোনো বই পাওয়া যায়নি।", signOut: "সাইন আউট", signingOut: "সাইন আউট হচ্ছে…",
    loading: "আপনার লাইব্রেরি লোড হচ্ছে…", loginRequired: "ব্যক্তিগত লাইব্রেরি দেখতে সাইন ইন করুন।",
    loadError: "লাইব্রেরি লোড করা যায়নি। আবার চেষ্টা করুন।", retry: "আবার চেষ্টা করুন",
    removeFailed: "বুকমার্ক সরানো যায়নি। আবার চেষ্টা করুন।",
    signOutFailed: "সাইন আউট করা যায়নি। আবার চেষ্টা করুন।", page: "পৃষ্ঠা",
    of: "মোট", savedOn: "সংরক্ষণের তারিখ", lastRead: "সর্বশেষ পড়েছেন", account: "সাইন ইন করেছেন",
    password: "পাসওয়ার্ড পরিবর্তন", settings: "অ্যাকাউন্ট সেটিংস", percent: "সম্পন্ন",
  },
};

function matchingBook(book: BookSummary | null, query: string) {
  if (!book || book.status !== "approved") return false;
  const term = query.trim().toLocaleLowerCase();
  if (!term) return true;
  return [book.title, book.author_name ?? "", book.language_code]
    .some((value) => value.toLocaleLowerCase().includes(term));
}

export default function PersonalLibraryPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const { language } = useLanguage();
  const t = { ...labels.en, ...(labels[language as keyof typeof labels] ?? {}) };
  const [email, setEmail] = useState("");
  const [bookmarks, setBookmarks] = useState<BookmarkRow[]>([]);
  const [progress, setProgress] = useState<ProgressRow[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [message, setMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    setMessage("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        router.replace("/login?next=%2Flibrary");
        return;
      }
      setEmail(authData.user.email ?? "");

      const [bookmarkResult, progressResult] = await Promise.all([
        supabase.from("bookmarks")
          .select("created_at,books!inner(id,title,author_name,language_code,page_count,status)")
          .eq("user_id", authData.user.id)
          .order("created_at", { ascending: false }),
        supabase.from("reading_progress")
          .select("page_number,progress_percent,updated_at,books!inner(id,title,author_name,language_code,page_count,status)")
          .eq("user_id", authData.user.id)
          .order("updated_at", { ascending: false }),
      ]);

      if (bookmarkResult.error || progressResult.error) {
        throw bookmarkResult.error ?? progressResult.error;
      }
      setBookmarks((bookmarkResult.data ?? []) as unknown as BookmarkRow[]);
      setProgress((progressResult.data ?? []) as unknown as ProgressRow[]);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [router, supabase]);

  useEffect(() => { void loadLibrary(); }, [loadLibrary, reloadKey]);

  async function removeBookmark(bookId: string) {
    if (removingId) return;
    setRemovingId(bookId);
    setMessage("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        router.replace("/login?next=%2Flibrary");
        return;
      }
      const { error } = await supabase.from("bookmarks")
        .delete()
        .eq("user_id", authData.user.id)
        .eq("book_id", bookId);
      if (error) throw error;
      setBookmarks((current) => current.filter((row) => row.books?.id !== bookId));
    } catch {
      setMessage(t.removeFailed);
    } finally {
      setRemovingId(null);
    }
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      router.replace("/");
      router.refresh();
    } catch {
      setMessage(t.signOutFailed);
      setSigningOut(false);
    }
  }

  const visibleBookmarks = bookmarks.filter((row) => matchingBook(row.books, query));
  const visibleProgress = progress.filter((row) => matchingBook(row.books, query));

  if (loading) return <main className="shell personal-library-shell"><p className="muted">{t.loading}</p></main>;
  if (loadError) return <main className="shell personal-library-shell">
    <Link className="muted" href="/">← {t.back}</Link>
    <section className="reader-panel"><p className="reader-error" role="alert">{t.loadError}</p>
      <button className="btn primary" type="button" onClick={() => setReloadKey((value) => value + 1)}>{t.retry}</button>
    </section>
  </main>;

  return <main className="shell personal-library-shell">
    <header className="personal-library-header">
      <div>
        <Link className="muted" href="/">← {t.back}</Link>
        <h1 className="reader-title">{t.title}</h1>
        <p className="muted">{t.subtitle}</p>
        <p className="reader-status">{t.account}: <strong>{email}</strong></p>
      </div>
      <div className="personal-library-actions">
        <Link className="btn primary" href="/submit">Share a book</Link>
        <Link className="btn" href="/account">{t.settings}</Link><Link className="btn" href="/account/password">{t.password}</Link>
        <button className="btn" type="button" disabled={signingOut} onClick={signOut}>{signingOut ? t.signingOut : t.signOut}</button>
      </div>
    </header>

    <label className="personal-library-search">
      <span className="sr-only">{t.search}</span>
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.search} />
    </label>
    {message && <p className="reader-error" role="alert">{message}</p>}

    <section className="section personal-library-section">
      <div className="personal-library-section-heading">
        <h2>{t.continue}</h2><span className="reader-status">{visibleProgress.length}</span>
      </div>
      {visibleProgress.length === 0 ? <p className="muted">{query ? t.emptySearch : t.noProgress}</p> : <div className="books personal-library-books">
        {visibleProgress.map((row) => row.books && <article className="book" key={row.books.id}>
          <small>{row.books.language_code.toUpperCase()}</small>
          <h3>{row.books.title}</h3>
          <p className="muted">{row.books.author_name || "Unknown author"}</p>
          <div className="library-progress-copy"><span>{t.page} {row.page_number}{row.books.page_count ? " " + t.of + " " + row.books.page_count : ""}</span><strong>{Math.round(Number(row.progress_percent) || 0)}%</strong></div>
          <div className="reader-progress-track"><span style={{ width: Math.min(100, Math.max(0, Number(row.progress_percent) || 0)) + "%" }} /></div>
          <Link className="btn primary book-read" href={"/read/" + row.books.id}>{t.resume}</Link>
        </article>)}
      </div>}
    </section>

    <section className="section personal-library-section">
      <div className="personal-library-section-heading">
        <h2>{t.saved}</h2><span className="reader-status">{visibleBookmarks.length}</span>
      </div>
      {visibleBookmarks.length === 0 ? <p className="muted">{query ? t.emptySearch : t.noSaved}</p> : <div className="books personal-library-books">
        {visibleBookmarks.map((row) => row.books && <article className="book" key={row.books.id}>
          <small>{row.books.language_code.toUpperCase()}</small>
          <h3>{row.books.title}</h3>
          <p className="muted">{row.books.author_name || "Unknown author"}</p>
          <div className="book-action-row">
            <Link className="btn book-details" href={"/books/" + row.books.id}>{t.details}</Link>
            <Link className="btn primary book-read" href={"/read/" + row.books.id}>{t.read}</Link>
          </div>
          <button className="btn library-remove-bookmark" type="button" disabled={removingId === row.books.id} onClick={() => removeBookmark(row.books!.id)}>
            {removingId === row.books.id ? t.removing : t.remove}
          </button>
        </article>)}
      </div>}
    </section>
  </main>;
}
