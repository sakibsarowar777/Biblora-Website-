"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PDFDocument } from "pdf-lib";
import { createClient } from "@/lib/supabase/client";

type Category = { id: string; slug: string; name: Record<string, string> };
type Language = { code: string; label: string; nativeName: string };
type RightsType = "public_domain" | "creative_commons" | "authorized" | "original_work";
type Submission = {
  id: string;
  title: string;
  status: "pending" | "approved" | "rejected" | "removed";
  created_at: string;
  rejection_reason: string | null;
};

type Props = {
  userId: string;
  email: string;
  displayName: string;
  categories: Category[];
  languages: Language[];
  categoryLoadError: boolean;
};

const MAX_PDF_BYTES = 50 * 1024 * 1024;
const MAX_COVER_BYTES = 5 * 1024 * 1024;

function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(2) + " MB";
}

function slugify(value: string) {
  return value.normalize("NFKD").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70) || "book";
}

async function inspectPdf(file: File) {
  if (!file || file.size <= 0) throw new Error("Choose a non-empty PDF file.");
  if (file.size > MAX_PDF_BYTES) throw new Error("The PDF exceeds the 50 MB upload limit.");
  const bytes = await file.arrayBuffer();
  const headerWindow = new Uint8Array(bytes.slice(0, Math.min(1024, bytes.byteLength)));
  if (!String.fromCharCode(...headerWindow).includes("%PDF-")) {
    throw new Error("This file does not have a valid PDF header.");
  }

  let document: PDFDocument;
  try {
    document = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: false });
  } catch {
    throw new Error("Biblora could not read this PDF. It may be damaged, unsupported, or password-protected.");
  }
  const pages = document.getPageCount();
  if (!Number.isInteger(pages) || pages < 1 || pages > 10000) {
    throw new Error("The PDF must contain between 1 and 10,000 pages.");
  }
  return pages;
}

async function inspectCover(file: File) {
  if (file.size <= 0 || file.size > MAX_COVER_BYTES) {
    throw new Error("The cover image must be between 1 byte and 5 MB.");
  }
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isPng = bytes.length >= 8 &&
    bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 &&
    bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10;
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp = bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (isPng) return { extension: "png", contentType: "image/png" };
  if (isJpeg) return { extension: "jpg", contentType: "image/jpeg" };
  if (isWebp) return { extension: "webp", contentType: "image/webp" };
  throw new Error("The cover must be a real PNG, JPG or WebP image.");
}

function isHttpUrl(value: string) {
  if (!value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export default function SubmissionForm({
  userId, email, displayName, categories, languages, categoryLoadError,
}: Props) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [author, setAuthor] = useState(displayName);
  const [publisher, setPublisher] = useState("");
  const [languageCode, setLanguageCode] = useState("en");
  const [countryCode, setCountryCode] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [isbn, setIsbn] = useState("");
  const [rightsType, setRightsType] = useState<RightsType>("original_work");
  const [rightsEvidenceUrl, setRightsEvidenceUrl] = useState("");
  const [rightsDeclaration, setRightsDeclaration] = useState("");
  const [confirmRights, setConfirmRights] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState("");
  const [mySubmissions, setMySubmissions] = useState<Submission[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(true);
  const [submissionsError, setSubmissionsError] = useState("");
  const [submissionsReload, setSubmissionsReload] = useState(0);

  useEffect(() => {
    if (!coverFile) { setCoverPreview(""); return; }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const orderedLanguages = useMemo(
    () => [...languages].sort((a, b) => a.label.localeCompare(b.label)),
    [languages],
  );

  useEffect(() => {
    let active = true;
    setSubmissionsLoading(true);
    setSubmissionsError("");
    void supabase.from("books")
      .select("id,title,status,created_at,rejection_reason")
      .eq("uploader_id", userId)
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setSubmissionsError("Your submissions could not be loaded. Please refresh the page.");
          setMySubmissions([]);
        } else {
          setMySubmissions((data ?? []) as Submission[]);
        }
        setSubmissionsLoading(false);
      });
    return () => { active = false; };
  }, [supabase, userId, submissionsReload]);


  function categoryName(category: Category) {
    return category.name?.en || category.name?.bn || category.slug;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    setProgress("");

    let uploadedPdfPath: string | null = null;
    let uploadedCoverPath: string | null = null;
    let databaseRecordCreated = false;

    try {
      const cleanTitle = title.trim();
      const cleanAuthor = author.trim();
      const cleanPublisher = publisher.trim();
      const cleanDeclaration = rightsDeclaration.trim();
      const cleanEvidence = rightsEvidenceUrl.trim();
      const cleanCountry = countryCode.trim().toUpperCase();

      if (cleanTitle.length < 2 || cleanTitle.length > 180) throw new Error("Book title must be between 2 and 180 characters.");
      if (cleanAuthor.length > 160 || cleanPublisher.length > 160) throw new Error("Author and publisher names must be 160 characters or fewer.");
      if (description.length > 5000) throw new Error("Description must be 5,000 characters or fewer.");
      if (isbn.trim().length > 32) throw new Error("ISBN must be 32 characters or fewer.");
      if (cleanCountry && !/^[A-Z]{2}$/.test(cleanCountry)) throw new Error("Country code must be a two-letter ISO code, such as BD or GB.");
      if (!languages.some((language) => language.code === languageCode)) throw new Error("Choose a supported book language.");
      if (cleanEvidence.length > 2000) throw new Error("Rights evidence URL must be 2,000 characters or fewer.");
      if (cleanDeclaration.length < 40 || cleanDeclaration.length > 5000) throw new Error("Please provide a rights declaration of 40 to 5,000 characters.");
      if (!confirmRights) throw new Error("Confirm that you have the right to submit and share this book.");
      if (rightsType !== "original_work" && !isHttpUrl(cleanEvidence)) {
        throw new Error("Add a public rights or licence evidence URL for this rights category.");
      }
      if (!pdfFile) throw new Error("Choose the book PDF before submitting.");

      setProgress("Checking the PDF file…");
      const pageCount = await inspectPdf(pdfFile);
      const coverInfo = coverFile ? await inspectCover(coverFile) : null;
      const bookId = crypto.randomUUID();
      const pdfPath = userId + "/" + crypto.randomUUID() + ".pdf";
      const coverPath = coverInfo ? userId + "/" + crypto.randomUUID() + "." + coverInfo.extension : null;

      setProgress("Uploading the private PDF…");
      const { error: pdfUploadError } = await supabase.storage.from("book-files").upload(pdfPath, pdfFile, {
        cacheControl: "3600", contentType: "application/pdf", upsert: false,
      });
      if (pdfUploadError) throw new Error("PDF upload failed: " + pdfUploadError.message);
      uploadedPdfPath = pdfPath;

      if (coverFile && coverInfo && coverPath) {
        setProgress("Uploading the book cover…");
        const { error: coverUploadError } = await supabase.storage.from("book-covers").upload(coverPath, coverFile, {
          cacheControl: "3600", contentType: coverInfo.contentType, upsert: false,
        });
        if (coverUploadError) throw new Error("Cover upload failed: " + coverUploadError.message);
        uploadedCoverPath = coverPath;
      }

      setProgress("Sending the book for rights review…");
      const { error: insertError } = await supabase.from("books").insert({
        id: bookId,
        uploader_id: userId,
        title: cleanTitle,
        slug: slugify(cleanTitle) + "-" + bookId.slice(0, 8),
        description: description.trim() || null,
        author_name: cleanAuthor || null,
        publisher_name: cleanPublisher || null,
        language_code: languageCode,
        country_code: cleanCountry || null,
        category_id: categoryId || null,
        isbn: isbn.trim() || null,
        cover_path: coverPath,
        pdf_path: pdfPath,
        file_size_bytes: pdfFile.size,
        page_count: pageCount,
        rights_type: rightsType,
        rights_evidence_url: cleanEvidence || null,
        rights_declaration: cleanDeclaration,
        status: "pending",
        allow_download: false,
        allow_translation: false,
        reviewed_by: null,
        reviewed_at: null,
        rejection_reason: null,
      });
      if (insertError) throw new Error("Book details could not be saved: " + insertError.message);
      databaseRecordCreated = true;
      setSubmissionsReload((value) => value + 1);

      setMessage("Your book has been submitted successfully. It will appear in the public library only after an administrator approves its rights and details.");
      setProgress("");
      setTitle("");
      setDescription("");
      setAuthor(displayName);
      setPublisher("");
      setCountryCode("");
      setCategoryId("");
      setIsbn("");
      setRightsType("original_work");
      setRightsEvidenceUrl("");
      setRightsDeclaration("");
      setConfirmRights(false);
      setPdfFile(null);
      setCoverFile(null);
      router.refresh();
    } catch (caught) {
      if (!databaseRecordCreated) {
        const cleanup: Promise<unknown>[] = [];
        if (uploadedPdfPath) cleanup.push(supabase.storage.from("book-files").remove([uploadedPdfPath]));
        if (uploadedCoverPath) cleanup.push(supabase.storage.from("book-covers").remove([uploadedCoverPath]));
        if (cleanup.length) await Promise.allSettled(cleanup);
      }
      setProgress("");
      setError(caught instanceof Error ? caught.message : "The book could not be submitted. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell submission-shell">
      <header className="submission-top">
        <Link href="/" className="brand">biblora<span>.</span></Link>
        <nav><Link href="/">Library</Link><Link href="/library">My library</Link><Link href="/studio">PDF Studio</Link></nav>
      </header>

      <section className="submission-hero">
        <p className="eyebrow">BIBLORA · COMMUNITY PUBLISHING</p>
        <h1>Share a book with the world.</h1>
        <p className="muted">Submit a PDF, describe the work, and provide clear rights information. Your book stays private until the review team approves it.</p>
      </section>

      <section className="submission-notice">
        <strong>Before you upload</strong>
        <p>Submit only your own work, public-domain material, a Creative Commons work whose exact licence permits sharing, or a work covered by documented permission. Do not upload a book merely because it is available online.</p>
        <p className="submission-account">Submitting as {email || "your signed-in account"}</p>
      </section>

      <form className="submission-form" onSubmit={submit}>
        <section className="submission-panel">
          <div className="submission-section-heading"><span>01</span><div><h2>Book information</h2><p>Tell readers what this book is.</p></div></div>
          <label className="submission-field">Book title *
            <input required minLength={2} maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Enter the book title" disabled={busy} />
          </label>
          <div className="submission-grid">
            <label className="submission-field">Author
              <input maxLength={160} value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="Author or creator" disabled={busy} />
            </label>
            <label className="submission-field">Publisher
              <input maxLength={160} value={publisher} onChange={(event) => setPublisher(event.target.value)} placeholder="Publisher (optional)" disabled={busy} />
            </label>
            <label className="submission-field">Book language *
              <select required value={languageCode} onChange={(event) => setLanguageCode(event.target.value)} disabled={busy}>
                {orderedLanguages.map((language) => <option key={language.code} value={language.code}>{language.nativeName} — {language.label}</option>)}
              </select>
            </label>
            <label className="submission-field">Country code
              <input maxLength={2} pattern="[A-Za-z]{2}" value={countryCode} onChange={(event) => setCountryCode(event.target.value.toUpperCase())} placeholder="BD, GB, US…" disabled={busy} />
            </label>
            <label className="submission-field">Category
              <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} disabled={busy || categoryLoadError}>
                <option value="">Choose a category (optional)</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{categoryName(category)}</option>)}
              </select>
              {categoryLoadError && <small className="submission-error-text">Categories could not be loaded. You can still submit without one.</small>}
            </label>
            <label className="submission-field">ISBN
              <input maxLength={32} value={isbn} onChange={(event) => setIsbn(event.target.value)} placeholder="ISBN (optional)" disabled={busy} />
            </label>
          </div>
          <label className="submission-field">Description
            <textarea rows={5} maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="A short, accurate description of the book…" disabled={busy} />
            <small>{description.length}/5,000 characters</small>
          </label>
        </section>

        <section className="submission-panel">
          <div className="submission-section-heading"><span>02</span><div><h2>Book files</h2><p>PDF files stay in private storage until approval.</p></div></div>
          <label className="submission-field">Book PDF *
            <input key={pdfFile?.name ?? "empty-pdf"} required type="file" accept="application/pdf,.pdf" onChange={(event) => setPdfFile(event.target.files?.[0] ?? null)} disabled={busy} />
            <small>PDF only · Maximum 50 MB · Password-protected or unreadable PDFs are rejected.</small>
          </label>
          {pdfFile && <div className="submission-file-row"><strong>{pdfFile.name}</strong><span>{fileSize(pdfFile.size)}</span></div>}
          <div className="submission-cover-layout">
            <label className="submission-field">Cover image
              <input key={coverFile?.name ?? "empty-cover"} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" onChange={(event) => setCoverFile(event.target.files?.[0] ?? null)} disabled={busy} />
              <small>PNG, JPG or WebP · Maximum 5 MB · Optional</small>
            </label>
            {coverPreview && <img className="submission-cover-preview" src={coverPreview} alt="Selected book cover preview" />}
          </div>
        </section>

        <section className="submission-panel">
          <div className="submission-section-heading"><span>03</span><div><h2>Rights and permission</h2><p>Rights information is reviewed before publication.</p></div></div>
          <label className="submission-field">Rights category *
            <select value={rightsType} onChange={(event) => setRightsType(event.target.value as RightsType)} disabled={busy}>
              <option value="original_work">My original work</option>
              <option value="public_domain">Public domain</option>
              <option value="creative_commons">Creative Commons</option>
              <option value="authorized">Written permission / authorized</option>
            </select>
          </label>
          <div className="rights-explainer">
            {rightsType === "original_work" && "Confirm that you created this work or control the rights needed to share it."}
            {rightsType === "public_domain" && "Provide a reliable source showing why the work is in the public domain in the relevant country."}
            {rightsType === "creative_commons" && "Link to the exact Creative Commons licence and verify that it permits the sharing and use you are requesting."}
            {rightsType === "authorized" && "Link to a permission statement or rights-holder authorization that covers this upload."}
          </div>
          {rightsType !== "original_work" && <label className="submission-field">Rights or licence evidence URL *
            <input required type="url" maxLength={2000} value={rightsEvidenceUrl} onChange={(event) => setRightsEvidenceUrl(event.target.value)} placeholder="https://…" disabled={busy} />
          </label>}
          <label className="submission-field">Rights declaration *
            <textarea required minLength={40} maxLength={5000} rows={5} value={rightsDeclaration} onChange={(event) => setRightsDeclaration(event.target.value)} placeholder="Explain who owns the work, what licence or permission applies, and why Biblora may publish this copy…" disabled={busy} />
            <small>{rightsDeclaration.length}/5,000 characters</small>
          </label>
          <label className="submission-confirm">
            <input type="checkbox" checked={confirmRights} onChange={(event) => setConfirmRights(event.target.checked)} disabled={busy} />
            <span>I confirm that the information is accurate and I have the legal right to submit this book for review. I understand it will not be published until approved.</span>
          </label>
        </section>

        {error && <p className="submission-alert error" role="alert">{error}</p>}
        {message && <p className="submission-alert success" role="status">{message}</p>}
        {progress && <p className="submission-progress" role="status">{progress}</p>}
        <div className="submission-submit-row"><Link className="btn" href="/">Cancel</Link><button className="btn primary" type="submit" disabled={busy || !pdfFile || !confirmRights}>{busy ? "Submitting…" : "Submit for review"}</button></div>
      </form>

      <section className="my-submissions-panel">
        <div className="my-submissions-heading">
          <div><p className="eyebrow">YOUR CONTRIBUTIONS</p><h2>My submissions</h2></div>
          <span>{mySubmissions.length} shown</span>
        </div>
        {submissionsLoading ? <p className="muted">Loading your submissions…</p>
          : submissionsError ? <p className="submission-error-text" role="alert">{submissionsError}</p>
          : mySubmissions.length === 0 ? <p className="muted">You have not submitted a book yet.</p>
          : <div className="my-submissions-list">
            {mySubmissions.map((item) => <article key={item.id} className="my-submission-row">
              <div><strong>{item.title}</strong><small>Submitted {new Date(item.created_at).toLocaleDateString()}</small>
                {item.status === "rejected" && item.rejection_reason && <p className="my-submission-reason">Review note: {item.rejection_reason}</p>}
              </div>
              <div className="my-submission-state">
                <span className={"submission-status " + item.status}>{item.status}</span>
                {item.status === "approved" && <Link href={"/books/" + item.id}>View published book</Link>}
              </div>
            </article>)}
          </div>}
      </section>

      <footer className="footer submission-footer">Biblora · Every book deserves a careful review.</footer>
    </main>
  );
}
