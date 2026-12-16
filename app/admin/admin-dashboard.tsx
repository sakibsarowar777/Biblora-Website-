"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { translationLanguageOptions } from "@/lib/i18n/languages";

type BookStatus = "pending" | "approved" | "rejected" | "removed";
type RightsType = "public_domain" | "creative_commons" | "authorized" | "original_work";
type Category = { id: string; slug: string; name: Record<string, string> };

type Book = {
  id: string;
  uploader_id: string | null;
  title: string;
  description: string | null;
  author_name: string | null;
  publisher_name: string | null;
  language_code: string;
  country_code: string | null;
  category_id: string | null;
  cover_path: string | null;
  pdf_path: string;
  file_size_bytes: number | null;
  page_count: number | null;
  isbn: string | null;
  rights_type: RightsType;
  rights_evidence_url: string | null;
  rights_declaration: string;
  allow_download: boolean;
  allow_translation: boolean;
  status: BookStatus;
  rejection_reason: string | null;
  created_at: string;
  reviewed_at: string | null;
};

type Props = { userId: string };
type Tab = BookStatus | "all";

const tabs: Array<{ id: Tab; label: string }> = [
  { id: "pending", label: "Pending review" },
  { id: "approved", label: "Published" },
  { id: "rejected", label: "Rejected" },
  { id: "removed", label: "Removed" },
  { id: "all", label: "All books" },
];

const rightsLabels: Record<RightsType, string> = {
  original_work: "Original work",
  public_domain: "Public domain",
  creative_commons: "Creative Commons",
  authorized: "Written permission / authorized",
};

function bytesLabel(bytes: number | null) {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return "Unknown size";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(2) + " MB";
}

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(date);
}

function isHttpUrl(value: string) {
  if (!value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export default function AdminDashboard({ userId }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Book | null>(null);
  const [tab, setTab] = useState<Tab>("pending");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewCoverUrl, setPreviewCoverUrl] = useState("");

  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editPublisher, setEditPublisher] = useState("");
  const [editLanguage, setEditLanguage] = useState("");
  const [editCountry, setEditCountry] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editIsbn, setEditIsbn] = useState("");
  const [editRightsType, setEditRightsType] = useState<RightsType>("original_work");
  const [editEvidence, setEditEvidence] = useState("");
  const [editDeclaration, setEditDeclaration] = useState("");
  const [allowDownload, setAllowDownload] = useState(false);
  const [allowTranslation, setAllowTranslation] = useState(false);

  async function refreshData() {
    setLoading(true);
    setError("");
    try {
      const [bookResult, categoryResult] = await Promise.all([
        supabase.from("books")
          .select("id,uploader_id,title,description,author_name,publisher_name,language_code,country_code,category_id,cover_path,pdf_path,file_size_bytes,page_count,isbn,rights_type,rights_evidence_url,rights_declaration,allow_download,allow_translation,status,rejection_reason,created_at,reviewed_at")
          .order("created_at", { ascending: false })
          .limit(500),
        supabase.from("categories").select("id,slug,name").order("sort_order"),
      ]);

      if (bookResult.error) throw new Error(bookResult.error.message);
      if (categoryResult.error) throw new Error(categoryResult.error.message);

      const nextBooks = (bookResult.data ?? []) as Book[];
      const uploaderIds = [...new Set(nextBooks.map((book) => book.uploader_id).filter((id): id is string => Boolean(id)))];
      let nextNames: Record<string, string> = {};
      if (uploaderIds.length) {
        const { data: profiles, error: profileError } = await supabase
          .from("profiles").select("id,display_name").in("id", uploaderIds);
        if (!profileError) {
          nextNames = Object.fromEntries((profiles ?? []).map((profile) => [
            profile.id,
            profile.display_name || "Biblora contributor",
          ]));
        }
      }

      setBooks(nextBooks);
      setCategories((categoryResult.data ?? []) as Category[]);
      setProfileNames(nextNames);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The book queue could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshData();
    // Load once on mount; refreshData is called explicitly after moderation actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  useEffect(() => {
    if (!selected) {
      setEditTitle("");
      setEditDescription("");
      setEditAuthor("");
      setEditPublisher("");
      setEditLanguage("");
      setEditCountry("");
      setEditCategory("");
      setEditIsbn("");
      setEditRightsType("original_work");
      setEditEvidence("");
      setEditDeclaration("");
      setAllowDownload(false);
      setAllowTranslation(false);
      setRejectReason("");
      setPreviewUrl("");
      setPreviewCoverUrl("");
      return;
    }
    setEditTitle(selected.title);
    setEditDescription(selected.description ?? "");
    setEditAuthor(selected.author_name ?? "");
    setEditPublisher(selected.publisher_name ?? "");
    setEditLanguage(selected.language_code);
    setEditCountry(selected.country_code ?? "");
    setEditCategory(selected.category_id ?? "");
    setEditIsbn(selected.isbn ?? "");
    setEditRightsType(selected.rights_type);
    setEditEvidence(selected.rights_evidence_url ?? "");
    setEditDeclaration(selected.rights_declaration ?? "");
    setAllowDownload(selected.allow_download);
    setAllowTranslation(selected.allow_translation);
    setRejectReason("");
    setPreviewUrl("");
    setPreviewCoverUrl("");
  }, [selected?.id]);

  const counts = useMemo(() => ({
    pending: books.filter((book) => book.status === "pending").length,
    approved: books.filter((book) => book.status === "approved").length,
    rejected: books.filter((book) => book.status === "rejected").length,
    removed: books.filter((book) => book.status === "removed").length,
    all: books.length,
  }), [books]);

  const visibleBooks = useMemo(() => {
    const term = query.trim().toLowerCase();
    return books.filter((book) => {
      if (tab !== "all" && book.status !== tab) return false;
      if (!term) return true;
      return [
        book.title,
        book.author_name ?? "",
        book.publisher_name ?? "",
        book.isbn ?? "",
        book.uploader_id ?? "",
        profileNames[book.uploader_id ?? ""] ?? "",
      ].some((value) => value.toLowerCase().includes(term));
    });
  }, [books, tab, query, profileNames]);

  function categoryLabel(categoryId: string | null) {
    if (!categoryId) return "Uncategorised";
    const category = categories.find((item) => item.id === categoryId);
    return category?.name?.en || category?.name?.bn || category?.slug || "Unknown category";
  }

  async function saveMetadata() {
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const cleanTitle = editTitle.trim();
      const cleanDeclaration = editDeclaration.trim();
      const country = editCountry.trim().toUpperCase();
      if (cleanTitle.length < 2 || cleanTitle.length > 180) throw new Error("Title must be between 2 and 180 characters.");
      if (editDescription.length > 5000) throw new Error("Description must be 5,000 characters or fewer.");
      if (
        !translationLanguageOptions.some((item) => item.code === editLanguage.trim()) &&
        editLanguage.trim() !== selected.language_code
      ) {
        throw new Error("Choose a language from Biblora's supported language list.");
      }
      if (editAuthor.trim().length > 160 || editPublisher.trim().length > 160) throw new Error("Author and publisher names must be 160 characters or fewer.");
      if (country && !/^[A-Z]{2}$/.test(country)) throw new Error("Country must be a two-letter ISO code.");
      if (editIsbn.trim().length > 32) throw new Error("ISBN must be 32 characters or fewer.");
      if (cleanDeclaration.length < 40 || cleanDeclaration.length > 5000) throw new Error("Rights declaration must be 40 to 5,000 characters.");
      if (editRightsType !== "original_work" && !isHttpUrl(editEvidence)) throw new Error("A valid rights evidence URL is required for this rights category.");

      const { data, error: updateError } = await supabase.from("books").update({
        title: cleanTitle,
        description: editDescription.trim() || null,
        author_name: editAuthor.trim() || null,
        publisher_name: editPublisher.trim() || null,
        language_code: editLanguage.trim(),
        country_code: country || null,
        category_id: editCategory || null,
        isbn: editIsbn.trim() || null,
        rights_type: editRightsType,
        rights_evidence_url: editEvidence.trim() || null,
        rights_declaration: cleanDeclaration,
        allow_download: selected.status === "approved" ? allowDownload : false,
        allow_translation: selected.status === "approved" ? allowTranslation : false,
      }).eq("id", selected.id).select("id").maybeSingle();

      if (updateError) throw new Error(updateError.message);
      if (!data) throw new Error("No book record was updated. Refresh and try again.");
      setMessage("Book details saved.");
      setSelected({
        ...selected,
        title: cleanTitle,
        description: editDescription.trim() || null,
        author_name: editAuthor.trim() || null,
        publisher_name: editPublisher.trim() || null,
        language_code: editLanguage.trim(),
        country_code: country || null,
        category_id: editCategory || null,
        isbn: editIsbn.trim() || null,
        rights_type: editRightsType,
        rights_evidence_url: editEvidence.trim() || null,
        rights_declaration: cleanDeclaration,
        allow_download: selected.status === "approved" ? allowDownload : false,
        allow_translation: selected.status === "approved" ? allowTranslation : false,
      });
      await refreshData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Book details could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function approveSelected() {
    if (!selected || busy || selected.status !== "pending") return;
    if (!window.confirm("Approve and publish “" + selected.title + "” to the public Biblora library?")) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const cleanTitle = editTitle.trim();
      const declaration = editDeclaration.trim();
      const country = editCountry.trim().toUpperCase();
      if (cleanTitle.length < 2 || cleanTitle.length > 180) throw new Error("Correct the book title before approval.");
      if (declaration.length < 40) throw new Error("The rights declaration is incomplete.");
      if (
        !translationLanguageOptions.some((item) => item.code === editLanguage.trim()) &&
        editLanguage.trim() !== selected.language_code
      ) {
        throw new Error("Choose a language from Biblora's supported language list.");
      }
      if (editRightsType !== "original_work" && !isHttpUrl(editEvidence)) throw new Error("Review and add a valid rights evidence URL before approval.");
      if (country && !/^[A-Z]{2}$/.test(country)) throw new Error("Country must be a two-letter ISO code.");

      const { data, error: updateError } = await supabase.from("books").update({
        title: cleanTitle,
        description: editDescription.trim() || null,
        author_name: editAuthor.trim() || null,
        publisher_name: editPublisher.trim() || null,
        language_code: editLanguage.trim(),
        country_code: country || null,
        category_id: editCategory || null,
        isbn: editIsbn.trim() || null,
        rights_type: editRightsType,
        rights_evidence_url: editEvidence.trim() || null,
        rights_declaration: declaration,
        status: "approved",
        rejection_reason: null,
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
        allow_download: allowDownload,
        allow_translation: allowTranslation,
      }).eq("id", selected.id).eq("status", "pending").select("id").maybeSingle();

      if (updateError) throw new Error(updateError.message);
      if (!data) throw new Error("The record changed before approval. Refresh the queue and review it again.");
      setMessage("Book approved and published in the Biblora library.");
      setTab("approved");
      setSelected(null);
      await refreshData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The book could not be approved.");
    } finally {
      setBusy(false);
    }
  }

  async function rejectSelected() {
    if (!selected || busy || selected.status !== "pending") return;
    const reason = rejectReason.trim();
    if (reason.length < 10 || reason.length > 1000) {
      setError("Provide a rejection reason of 10 to 1,000 characters.");
      return;
    }
    if (!window.confirm("Reject “" + selected.title + "” with the reason entered above?")) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { data, error: updateError } = await supabase.from("books").update({
        status: "rejected",
        rejection_reason: reason,
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
        allow_download: false,
        allow_translation: false,
      }).eq("id", selected.id).eq("status", "pending").select("id").maybeSingle();

      if (updateError) throw new Error(updateError.message);
      if (!data) throw new Error("The record changed before rejection. Refresh the queue and review it again.");
      setMessage("Submission rejected. The PDF remains private and is retained for the submitter's records.");
      setTab("rejected");
      setSelected(null);
      await refreshData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The submission could not be rejected.");
    } finally {
      setBusy(false);
    }
  }

  async function removeSelected() {
    if (!selected || busy || selected.status === "removed") return;
    if (!window.confirm("Remove this book from the public library? The stored PDF will be retained.")) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { data, error: updateError } = await supabase.from("books").update({
        status: "removed",
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
        allow_download: false,
        allow_translation: false,
      }).eq("id", selected.id).select("id").maybeSingle();
      if (updateError) throw new Error(updateError.message);
      if (!data) throw new Error("No book record was updated. Refresh and try again.");
      setMessage("Book removed from public catalogue. Its file has been retained.");
      setTab("removed");
      setSelected(null);
      await refreshData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The book could not be removed.");
    } finally {
      setBusy(false);
    }
  }

  async function reopenSelected() {
    if (!selected || busy || selected.status !== "rejected") return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { data, error: updateError } = await supabase.from("books").update({
        status: "pending",
        rejection_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        allow_download: false,
        allow_translation: false,
      }).eq("id", selected.id).eq("status", "rejected").select("id").maybeSingle();
      if (updateError) throw new Error(updateError.message);
      if (!data) throw new Error("The record changed before it could be reopened.");
      setMessage("Submission returned to the pending review queue.");
      setTab("pending");
      setSelected(null);
      await refreshData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The submission could not be reopened.");
    } finally {
      setBusy(false);
    }
  }

  async function openPdfPreview(book: Book) {
    if (busy) return;
    setError("");
    setMessage("");
    setPreviewUrl("");
    setPreviewCoverUrl("");
    setSelected(book);
    setBusy(true);
    try {
      const [pdfResult, coverResult] = await Promise.all([
        supabase.storage.from("book-files").createSignedUrl(book.pdf_path, 300),
        book.cover_path
          ? supabase.storage.from("book-covers").createSignedUrl(book.cover_path, 300)
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (pdfResult.error || !pdfResult.data?.signedUrl) {
        throw new Error(pdfResult.error?.message || "A temporary PDF preview link could not be created.");
      }
      setPreviewUrl(pdfResult.data.signedUrl);
      if (!coverResult.error && coverResult.data?.signedUrl) {
        setPreviewCoverUrl(coverResult.data.signedUrl);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "PDF preview could not be opened.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell admin-shell">
      <header className="admin-top">
        <Link href="/" className="brand">biblora<span>.</span></Link>
        <nav><Link href="/">Public library</Link><Link href="/submit">Submit a book</Link><Link href="/library">My library</Link></nav>
      </header>

      <section className="admin-hero">
        <div>
          <p className="eyebrow">BIBLORA · CONTROL ROOM</p>
          <h1>Book Review Desk</h1>
          <p className="muted">Review submissions, verify rights evidence, and decide what becomes part of the public library.</p>
        </div>
        <button className="btn" type="button" onClick={() => void refreshData()} disabled={loading || busy}>Refresh queue</button>
      </section>

      <section className="admin-stats">
        <div><span>Pending</span><strong>{counts.pending}</strong></div>
        <div><span>Published</span><strong>{counts.approved}</strong></div>
        <div><span>Rejected</span><strong>{counts.rejected}</strong></div>
        <div><span>Removed</span><strong>{counts.removed}</strong></div>
      </section>

      {error && <p className="admin-alert error" role="alert">{error}</p>}
      {message && <p className="admin-alert success" role="status">{message}</p>}

      <div className="admin-layout">
        <section className="admin-queue">
          <div className="admin-queue-heading"><h2>Submissions</h2><span>{visibleBooks.length} shown</span></div>
          {books.length === 500 && <p className="muted" role="note">Showing the latest 500 records. Older submissions may require a future paginated view.</p>}
          <label className="admin-search">Search books, authors or submitters
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search…" />
          </label>
          <div className="admin-tabs" role="tablist" aria-label="Book status filters">
            {tabs.map((item) => <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? "selected" : ""}
              onClick={() => { setTab(item.id); setSelected(null); setError(""); setMessage(""); }}
            >{item.label} <span>{counts[item.id]}</span></button>)}
          </div>

          {loading ? <p className="muted">Loading review queue…</p> : visibleBooks.length === 0 ? (
            <div className="admin-empty"><strong>No books in this view</strong><p>New submissions will appear here after contributors submit them.</p></div>
          ) : (
            <div className="admin-book-list">
              {visibleBooks.map((book) => (
                <button key={book.id} type="button" disabled={busy} className={"admin-book-row" + (selected?.id === book.id ? " selected" : "")} onClick={() => { setSelected(book); setError(""); setMessage(""); }}>
                  <span className="admin-cover-fallback" aria-hidden="true">B</span>
                  <span className="admin-book-summary">
                    <strong>{book.title}</strong>
                    <small>{book.author_name || "Author not provided"} · {book.language_code.toUpperCase()}</small>
                    <small>{profileNames[book.uploader_id ?? ""] || "Contributor"} · {dateLabel(book.created_at)}</small>
                  </span>
                  <span className={"admin-status " + book.status}>{book.status}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="admin-review">
          {!selected ? (
            <div className="admin-empty admin-detail-empty"><strong>Select a book to review</strong><p>Review the PDF, verify rights evidence and check metadata before publication.</p></div>
          ) : (
            <>
              <div className="admin-detail-heading">
                <div>
                  <p className="eyebrow">SUBMISSION DETAILS</p>
                  <h2>{selected.title}</h2>
                  <span className={"admin-status " + selected.status}>{selected.status}</span>
                </div>
                {selected.cover_path && previewCoverUrl && <img src={previewCoverUrl} alt="Book cover" />}
              </div>

              <div className="admin-facts">
                <div><span>Submitted</span><strong>{dateLabel(selected.created_at)}</strong></div>
                <div><span>Contributor</span><strong>{profileNames[selected.uploader_id ?? ""] || selected.uploader_id?.slice(0, 8) || "Unknown"}</strong></div>
                <div><span>PDF file</span><strong>{bytesLabel(selected.file_size_bytes)} · {selected.page_count ?? "?"} pages</strong></div>
                <div><span>ISBN</span><strong>{selected.isbn || "Not provided"}</strong></div>
              </div>

              <button className="btn admin-preview-button" type="button" onClick={() => void openPdfPreview(selected)} disabled={busy}>Preview private PDF</button>
              {previewUrl && <div className="admin-pdf-preview"><iframe title={"PDF preview: " + selected.title} src={previewUrl} /><small>Temporary preview link expires in five minutes.</small></div>}

              <div className="admin-rights-box">
                <h3>Rights evidence review</h3>
                <p><strong>Category:</strong> {rightsLabels[selected.rights_type]}</p>
                {selected.rights_evidence_url && isHttpUrl(selected.rights_evidence_url)
                  ? <p><strong>Evidence:</strong> <a href={selected.rights_evidence_url} target="_blank" rel="noopener noreferrer">Open evidence link</a></p>
                  : selected.rights_evidence_url
                    ? <p className="admin-warning">The stored evidence URL is invalid. Replace it with a safe HTTPS/HTTP link before approval.</p>
                    : <p className="admin-warning">No external rights evidence link was supplied. Confirm that this is an original work before approval.</p>}
                <p className="admin-declaration">{selected.rights_declaration}</p>
                {selected.rejection_reason && <p className="admin-warning"><strong>Previous rejection:</strong> {selected.rejection_reason}</p>}
              </div>

              <div className="admin-edit-panel">
                <h3>Verify and edit metadata</h3>
                <label>Title<input value={editTitle} maxLength={180} onChange={(event) => setEditTitle(event.target.value)} disabled={busy} /></label>
                <div className="admin-edit-grid">
                  <label>Author<input value={editAuthor} maxLength={160} onChange={(event) => setEditAuthor(event.target.value)} disabled={busy} /></label>
                  <label>Publisher<input value={editPublisher} maxLength={160} onChange={(event) => setEditPublisher(event.target.value)} disabled={busy} /></label>
                  <label>Book language<select value={editLanguage} onChange={(event) => setEditLanguage(event.target.value)} disabled={busy}>
                    {translationLanguageOptions.map((language) => <option key={language.code} value={language.code}>{language.nativeName} — {language.label}</option>)}
                    {!translationLanguageOptions.some((language) => language.code === editLanguage) && <option value={editLanguage}>Existing code: {editLanguage}</option>}
                  </select></label>
                  <label>Country code<input value={editCountry} maxLength={2} onChange={(event) => setEditCountry(event.target.value.toUpperCase())} disabled={busy} /></label>
                  <label>Category<select value={editCategory} onChange={(event) => setEditCategory(event.target.value)} disabled={busy}><option value="">No category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name?.en || category.name?.bn || category.slug}</option>)}</select></label>
                  <label>ISBN<input value={editIsbn} maxLength={32} onChange={(event) => setEditIsbn(event.target.value)} disabled={busy} /></label>
                </div>
                <label>Description<textarea rows={4} maxLength={5000} value={editDescription} onChange={(event) => setEditDescription(event.target.value)} disabled={busy} /></label>
                <label>Rights category<select value={editRightsType} onChange={(event) => setEditRightsType(event.target.value as RightsType)} disabled={busy}><option value="original_work">Original work</option><option value="public_domain">Public domain</option><option value="creative_commons">Creative Commons</option><option value="authorized">Written permission / authorized</option></select></label>
                {editRightsType !== "original_work" && <label>Rights evidence URL<input value={editEvidence} maxLength={2000} onChange={(event) => setEditEvidence(event.target.value)} disabled={busy} /></label>}
                <label>Rights declaration<textarea rows={4} maxLength={5000} value={editDeclaration} onChange={(event) => setEditDeclaration(event.target.value)} disabled={busy} /></label>

                <div className="admin-permissions">
                  <label><input type="checkbox" checked={allowDownload} onChange={(event) => setAllowDownload(event.target.checked)} disabled={busy || (selected.status !== "pending" && selected.status !== "approved")} /> Show a direct PDF download link after approval</label>
                  <label><input type="checkbox" checked={allowTranslation} onChange={(event) => setAllowTranslation(event.target.checked)} disabled={busy || (selected.status !== "pending" && selected.status !== "approved")} /> Allow community translation after approval</label>
                  <small>Only enable these after checking the exact rights or licence terms. For pending books, the selections apply when you approve and publish. For already published books, use Save metadata changes to update them. The download toggle controls Biblora's direct download link; it is not DRM or copy protection for a PDF that readers can already view. Public-domain works may be translation-eligible under Biblora's rights rules.</small>
                </div>

                <button type="button" className="btn" onClick={() => void saveMetadata()} disabled={busy}>Save metadata changes</button>
              </div>

              {selected.status === "pending" && (
                <div className="admin-decision-panel">
                  <h3>Review decision</h3>
                  <label>Rejection reason (required only when rejecting)
                    <textarea rows={3} maxLength={1000} value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} placeholder="Explain what must be corrected…" disabled={busy} />
                  </label>
                  <div className="admin-decision-actions">
                    <button type="button" className="btn admin-reject" onClick={() => void rejectSelected()} disabled={busy}>Reject submission</button>
                    <button type="button" className="btn primary" onClick={() => void approveSelected()} disabled={busy}>Approve and publish</button>
                  </div>
                </div>
              )}

              {selected.status === "rejected" && <button type="button" className="btn primary" onClick={() => void reopenSelected()} disabled={busy}>Return to pending review</button>}
              {selected.status !== "removed" && <button type="button" className="btn admin-remove" onClick={() => void removeSelected()} disabled={busy}>Remove from public library</button>}
            </>
          )}
        </section>
      </div>

      <footer className="footer admin-footer">Biblora · Moderation actions are protected by Supabase Row Level Security.</footer>
    </main>
  );
}
