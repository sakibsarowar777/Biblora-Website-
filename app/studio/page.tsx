"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import Link from "next/link";
import {
  addTextNote,
  duplicatePages,
  cropPages,
  reversePages,
  inspectPdfFormFields,
  fillPdfFormFields,
  flattenPdfForm,
  addImageStamp,
  addShapeOverlay,
  addTextBox,
  addPageNumbers,
  highlightPages,
  updatePdfMetadata,
  addWatermark,
  deletePages,
  extractPages,
  getPdfPageCount,
  imagesToPdf,
  mergePdfs,
  optimizePdf,
  reorderPages,
  rotatePages,
  suggestedOutputName,
  textToPdf,
  type PdfResult,
} from "@/lib/pdf-studio";

type ToolTab = "pages" | "duplicate" | "crop" | "reverse" | "forms" | "stamp" | "rotate" | "merge" | "edit" | "number" | "highlight" | "metadata" | "create" | "optimize";

const tabs: { id: ToolTab; label: string }[] = [
  { id: "pages", label: "Split & organize" },
  { id: "duplicate", label: "Duplicate pages" },
  { id: "crop", label: "Crop pages" },
  { id: "reverse", label: "Reverse pages" },
  { id: "forms", label: "PDF forms" },
  { id: "stamp", label: "Image / signature stamp" },
  { id: "annotation", label: "Text & shapes" },
  { id: "rotate", label: "Rotate" },
  { id: "merge", label: "Merge" },
  { id: "edit", label: "Text & watermark" },
  { id: "number", label: "Page numbers" },
  { id: "highlight", label: "Highlight" },
  { id: "metadata", label: "Document info" },
  { id: "create", label: "Create PDF" },
  { id: "optimize", label: "Optimize" },
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(2) + " MB";
}

function toSafeFile(bytes: Uint8Array, name: string) {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new File([buffer], name, { type: "application/pdf" });
}

export default function PdfStudioPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [tab, setTab] = useState<ToolTab>("pages");
  const [pageRange, setPageRange] = useState("all");
  const [pageOrder, setPageOrder] = useState("");
  const [rotation, setRotation] = useState<90 | 180 | 270>(90);
  const [cropTop, setCropTop] = useState("0");
  const [cropRight, setCropRight] = useState("0");
  const [cropBottom, setCropBottom] = useState("0");
  const [cropLeft, setCropLeft] = useState("0");
  const [formJson, setFormJson] = useState("{}");
  const [formFields, setFormFields] = useState<Array<{name:string; type:string}>>([]);
  const [stampFile, setStampFile] = useState<File | null>(null);
  const [stampX, setStampX] = useState("65");
  const [stampY, setStampY] = useState("10");
  const [stampWidth, setStampWidth] = useState("25");
  const [stampHeight, setStampHeight] = useState("15");
  const [annotationKind, setAnnotationKind] = useState<"rectangle" | "ellipse" | "line" | "underline" | "strike">("rectangle");
  const [annotationX, setAnnotationX] = useState("10");
  const [annotationY, setAnnotationY] = useState("20");
  const [annotationWidth, setAnnotationWidth] = useState("45");
  const [annotationHeight, setAnnotationHeight] = useState("12");
  const [annotationColor, setAnnotationColor] = useState("#e04545");
  const [annotationBorder, setAnnotationBorder] = useState("2");
  const [annotationOpacity, setAnnotationOpacity] = useState("0.12");
  const [boxText, setBoxText] = useState("");
  const [boxX, setBoxX] = useState("10");
  const [boxY, setBoxY] = useState("15");
  const [boxWidth, setBoxWidth] = useState("80");
  const [boxFontSize, setBoxFontSize] = useState("12");
  const [boxColor, setBoxColor] = useState("#202938");
  const [watermark, setWatermark] = useState("BIBLORA");
  const [note, setNote] = useState("");
  const [documentText, setDocumentText] = useState("");
  const [documentTitle, setDocumentTitle] = useState("My Biblora document");
  const [numberStart, setNumberStart] = useState("1");
  const [numberPosition, setNumberPosition] = useState<"bottom-center" | "bottom-right" | "top-right">("bottom-center");
  const [highlightColor, setHighlightColor] = useState<"yellow" | "blue" | "green">("yellow");
  const [metaTitle, setMetaTitle] = useState("");
  const [metaAuthor, setMetaAuthor] = useState("");
  const [metaSubject, setMetaSubject] = useState("");
  const [metaKeywords, setMetaKeywords] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [lastChange, setLastChange] = useState("");

  const activeFile = files[0] ?? null;
  const totalSize = useMemo(() => files.reduce((sum, file) => sum + file.size, 0), [files]);

  useEffect(() => {
    if (!activeFile) {
      setPageCount(null);
      setPreviewUrl("");
      return;
    }
    let active = true;
    const url = URL.createObjectURL(activeFile);
    setPreviewUrl(url);
    setPageCount(null);
    void getPdfPageCount(activeFile).then((count) => {
      if (active) setPageCount(count);
    }).catch((caught) => {
      if (active) setError(caught instanceof Error ? caught.message : "Could not inspect this PDF.");
    });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [activeFile]);

  useEffect(() => {
    if (pageCount) setPageOrder(Array.from({ length: pageCount }, (_, index) => index + 1).join(", "));
  }, [pageCount]);

  function addPdfFiles(event: ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!incoming.length) return;
    const accepted = incoming.filter((file) =>
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"),
    );
    if (accepted.length !== incoming.length) {
      setError("Some selected files were skipped because they are not PDFs.");
    } else {
      setError("");
    }
    const merged = [...files, ...accepted].filter((file, index, all) =>
      all.findIndex((candidate) =>
        candidate.name === file.name && candidate.size === file.size && candidate.lastModified === file.lastModified,
      ) === index,
    );
    if (merged.reduce((sum, file) => sum + file.size, 0) > 100 * 1024 * 1024) {
      setError("The PDF queue is limited to 100 MB in total.");
      return;
    }
    setFiles(merged);
    setMessage("");
  }

  function addImageFiles(event: ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(event.target.files ?? []);
    event.target.value = "";
    const accepted = incoming.filter((file) =>
      file.type === "image/jpeg" || file.type === "image/png" ||
      /\\.jpe?g$/i.test(file.name) || /\\.png$/i.test(file.name),
    );
    if (accepted.length !== incoming.length) setError("Only JPG and PNG images can be added to a PDF.");
    else setError("");
    setImageFiles(accepted);
  }

  function clearWorkspace() {
    if (busy) return;
    setFiles([]);
    setImageFiles([]);
    setPageRange("all");
    setPageOrder("");
    setError("");
    setMessage("");
    setLastChange("");
  }

  async function runPdfOperation(
    label: string,
    suffix: string,
    operation: () => Promise<PdfResult>,
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const original = activeFile;
      const result = await operation();
      const name = suggestedOutputName(original?.name ?? documentTitle, suffix);
      const output = toSafeFile(result.bytes, name);
      setFiles([output]);
      setMessage(label + " complete. Your new PDF is ready in this browser.");
      setLastChange(
        result.pageCount + " pages · " + formatBytes(output.size) +
        (original ? " · Source " + formatBytes(original.size) : ""),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : label + " failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function runFormInspection() {
    if (!activeFile || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const fields = await inspectPdfFormFields(activeFile);
      setFormFields(fields);
      setMessage(fields.length ? fields.length + " form field(s) found." : "No interactive form fields were found.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not inspect PDF form fields.");
    } finally { setBusy(false); }
  }

  async function runImageCreate() {
    if (!imageFiles.length || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await imagesToPdf(imageFiles);
      const output = toSafeFile(result.bytes, suggestedOutputName("images", "converted"));
      setFiles([output]);
      setMessage("Image-to-PDF conversion complete. Your PDF is ready locally.");
      setLastChange(result.pageCount + " pages · " + formatBytes(output.size));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create a PDF from these images.");
    } finally {
      setBusy(false);
    }
  }

  async function runTextCreate() {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await textToPdf(documentText, documentTitle);
      const output = toSafeFile(result.bytes, suggestedOutputName(documentTitle, "created"));
      setFiles([output]);
      setMessage("Text-to-PDF creation complete. Your PDF is ready locally.");
      setLastChange(result.pageCount + " pages · " + formatBytes(output.size));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create this PDF.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="studio">
    <header className="studio-top">
      <Link href="/" className="studio-brand">biblora<span>.</span></Link>
      <nav><Link href="/">Library</Link><span>PDF Studio</span><Link href="/offline">Private Vault</Link></nav>
    </header>

    <section className="studio-hero">
      <div className="studio-kicker">YOUR PRIVATE DOCUMENT WORKSPACE</div>
      <h1>PDF Studio</h1>
      <p>Advanced PDF tools for document cleanup, page control, annotations and metadata — processed privately in your browser.</p>
      <div className="studio-privacy">🔒 Local processing: selected PDF and image files stay in this browser. They are not uploaded to Biblora or published to the library.</div>
    </section>

    <section className="studio-upload">
      <div className="upload-symbol">↑</div>
      <h2>{activeFile ? "Your PDF workspace is ready" : "Start with your PDF files"}</h2>
      <p>{activeFile ? activeFile.name : "Choose one PDF to edit, or multiple PDFs to merge."}</p>
      <div className="studio-upload-actions">
        <label className="studio-button" htmlFor="studio-files">{files.length ? "Add / replace PDF files" : "Choose PDF files"}</label>
        <input id="studio-files" type="file" accept="application/pdf,.pdf" multiple onChange={addPdfFiles} />
        {files.length > 0 && <button type="button" className="studio-button secondary" onClick={clearWorkspace} disabled={busy}>Clear workspace</button>}
      </div>
      {files.length > 0 && <div className="studio-file-list">
        {files.map((file, index) => <div className="studio-file-row" key={file.name + file.lastModified + index}>
          <span><strong>{index + 1}.</strong> {file.name} <small>{formatBytes(file.size)}</small></span>
          <button type="button" className="text-button" disabled={busy} onClick={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
        </div>)}
        <div className="file-meta">{files.length} PDF file(s) · {formatBytes(totalSize)} total · {files.length === 1 ? pageCount === null ? "Checking pages…" : pageCount + " pages" : "Ready for merge"}</div>
      </div>}
    </section>

    {activeFile && previewUrl && <section className="studio-preview">
      <div className="studio-section-heading"><div><div className="studio-kicker">LOCAL DOCUMENT PREVIEW</div><h2>{activeFile.name}</h2></div>
        <a className="studio-button secondary" href={previewUrl} download={activeFile.name}>Download current PDF</a>
      </div>
      <iframe title="Local PDF preview" src={previewUrl} />
      {lastChange && <div className="file-meta">{lastChange}</div>}
    </section>}

    <section className="studio-workspace">
      <div className="studio-kicker">PDF OPERATIONS</div>
      <h2>Choose what you want to do</h2>
      <div className="studio-tabs" role="tablist" aria-label="PDF tools">
        {tabs.map((item) => <button type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "studio-tab selected" : "studio-tab"} key={item.id} onClick={() => { setTab(item.id); setError(""); setMessage(""); }}>{item.label}</button>)}
      </div>

      {tab === "pages" && <div className="studio-tool-panel">
        <h3>Extract, delete or reorder pages</h3>
        <p>Enter page numbers using a range such as <code>1-3, 5, 8</code>. Page numbers start at 1.</p>
        <label className="studio-field">Page selection
          <input value={pageRange} onChange={(event) => setPageRange(event.target.value)} placeholder="all or 1-3, 5" disabled={!activeFile || busy} />
        </label>
        <div className="studio-action-row">
          <button className="studio-button" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("Page extraction", "pages", () => extractPages(activeFile!, pageRange))}>{busy ? "Working…" : "Extract selected pages"}</button>
          <button className="studio-button secondary" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("Page deletion", "organized", () => deletePages(activeFile!, pageRange))}>Delete selected pages</button>
        </div>
        <div className="studio-separator" />
        <label className="studio-field">New page order (include every page exactly once)
          <input value={pageOrder} onChange={(event) => setPageOrder(event.target.value)} placeholder="2, 1, 3, 4" disabled={!activeFile || busy} />
        </label>
        <button className="studio-button secondary" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("Page reordering", "reordered", () => reorderPages(activeFile!, pageOrder))}>Apply page order</button>
      </div>}

      {tab === "duplicate" && <div className="studio-tool-panel">
        <h3>Duplicate selected pages</h3><p>Keep the original pages and append copies of the selected pages in the order entered.</p>
        <label className="studio-field">Pages to duplicate<input value={pageRange} onChange={(event) => setPageRange(event.target.value)} placeholder="1, 3-5" disabled={!activeFile || busy} /></label>
        <button className="studio-button" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("Page duplication", "duplicated", () => duplicatePages(activeFile!, pageRange))}>Duplicate selected pages</button>
      </div>}

      {tab === "crop" && <div className="studio-tool-panel">
        <h3>Crop page margins</h3><p>Set the visible crop box for selected pages. Measurements use PDF points (72 pt = 1 inch); original page content is not erased.</p>
        <label className="studio-field">Pages<input value={pageRange} onChange={(event) => setPageRange(event.target.value)} placeholder="all or 1, 3-5" disabled={!activeFile || busy} /></label>
        <div className="studio-action-row">
          <label className="studio-field">Top (pt)<input type="number" min="0" max="2000" value={cropTop} onChange={(event) => setCropTop(event.target.value)} disabled={!activeFile || busy} /></label>
          <label className="studio-field">Right (pt)<input type="number" min="0" max="2000" value={cropRight} onChange={(event) => setCropRight(event.target.value)} disabled={!activeFile || busy} /></label>
          <label className="studio-field">Bottom (pt)<input type="number" min="0" max="2000" value={cropBottom} onChange={(event) => setCropBottom(event.target.value)} disabled={!activeFile || busy} /></label>
          <label className="studio-field">Left (pt)<input type="number" min="0" max="2000" value={cropLeft} onChange={(event) => setCropLeft(event.target.value)} disabled={!activeFile || busy} /></label>
        </div>
        <button className="studio-button" type="button" disabled={!activeFile || busy || [cropTop,cropRight,cropBottom,cropLeft].some((value) => !/^\\d+(\\.\\d+)?$/.test(value))} onClick={() => runPdfOperation("Page crop", "cropped", () => cropPages(activeFile!, pageRange, {top:Number(cropTop),right:Number(cropRight),bottom:Number(cropBottom),left:Number(cropLeft)}))}>Apply crop box</button>
      </div>}

      {tab === "duplicate" && <div className="studio-tool-panel">
        <h3>Duplicate selected pages</h3><p>Keep the original pages and append copies of the selected pages in the same order.</p>
        <label className="studio-field">Pages to duplicate<input value={pageRange} onChange={(event) => setPageRange(event.target.value)} placeholder="1, 3-5" disabled={!activeFile || busy} /></label>
        <button className="studio-button" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("Page duplication", "duplicated", () => duplicatePages(activeFile!, pageRange))}>Duplicate selected pages</button>
      </div>}

      {tab === "crop" && <div className="studio-tool-panel">
        <h3>Crop page margins</h3><p>Changes the visible crop box only; it does not erase hidden page content. Measurements use PDF points (72 pt = 1 inch).</p>
        <label className="studio-field">Pages<input value={pageRange} onChange={(event) => setPageRange(event.target.value)} placeholder="all or 1, 3-5" disabled={!activeFile || busy} /></label>
        <div className="studio-action-row">
          <label className="studio-field">Top (pt)<input type="number" min="0" max="2000" value={cropTop} onChange={(event) => setCropTop(event.target.value)} disabled={!activeFile || busy} /></label>
          <label className="studio-field">Right (pt)<input type="number" min="0" max="2000" value={cropRight} onChange={(event) => setCropRight(event.target.value)} disabled={!activeFile || busy} /></label>
          <label className="studio-field">Bottom (pt)<input type="number" min="0" max="2000" value={cropBottom} onChange={(event) => setCropBottom(event.target.value)} disabled={!activeFile || busy} /></label>
          <label className="studio-field">Left (pt)<input type="number" min="0" max="2000" value={cropLeft} onChange={(event) => setCropLeft(event.target.value)} disabled={!activeFile || busy} /></label>
        </div>
        <button className="studio-button" type="button" disabled={!activeFile || busy || [cropTop,cropRight,cropBottom,cropLeft].some((value) => !/^\\d+(\\.\\d+)?$/.test(value))} onClick={() => runPdfOperation("Page crop", "cropped", () => cropPages(activeFile!, pageRange, {top:Number(cropTop),right:Number(cropRight),bottom:Number(cropBottom),left:Number(cropLeft)}))}>Apply crop box</button>
      </div>}

      {tab === "reverse" && <div className="studio-tool-panel">
        <h3>Reverse page order</h3><p>Create a new PDF with every page in reverse order.</p>
        <button className="studio-button" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("Reverse page order", "reversed", () => reversePages(activeFile!))}>Reverse all pages</button>
      </div>}

      {tab === "forms" && <div className="studio-tool-panel">
        <h3>Inspect and fill interactive PDF forms</h3><p>Inspect field names first. Then enter a JSON object using those exact names. Text, checkbox, dropdown and radio fields are supported where the source PDF exposes them.</p>
        <button className="studio-button secondary" type="button" disabled={!activeFile || busy} onClick={runFormInspection}>Inspect form fields</button>
        {formFields.length > 0 && <div className="studio-merge-list">{formFields.map((field) => <div key={field.name}><span>{field.name}</span><small>{field.type}</small></div>)}</div>}
        <label className="studio-field">Field values (JSON)<textarea rows={6} value={formJson} onChange={(event) => setFormJson(event.target.value)} disabled={!activeFile || busy} placeholder={'{"Full name":"Your name","Accept terms":true}'} /></label>
        <button className="studio-button" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("PDF form fill", "form-filled", () => fillPdfFormFields(activeFile!, formJson))}>Fill form fields</button>
        <div className="studio-separator" />
        <p>Flattening converts interactive fields into page appearance; afterward those fields are no longer editable as form controls.</p>
        <button className="studio-button secondary" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("Form flattening", "flattened", () => flattenPdfForm(activeFile!))}>Flatten form</button>
      </div>}

      {tab === "stamp" && <div className="studio-tool-panel">
        <h3>Add an image stamp or signature image</h3><p>Places a JPG or PNG image on chosen pages. This is a visual stamp, not a certificate-backed digital signature.</p>
        <label className="studio-field">Stamp image (JPG / PNG)<input type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" disabled={busy} onChange={(event) => setStampFile(event.target.files?.[0] ?? null)} /></label>
        {stampFile && <div className="file-meta">{stampFile.name} · {formatBytes(stampFile.size)}</div>}
        <label className="studio-field">Pages<input value={pageRange} onChange={(event) => setPageRange(event.target.value)} placeholder="all or 1, 3-5" disabled={!activeFile || busy} /></label>
        <div className="studio-action-row">
          <label className="studio-field">X from left (%)<input type="number" min="0" max="100" value={stampX} onChange={(event) => setStampX(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Y from top (%)<input type="number" min="0" max="100" value={stampY} onChange={(event) => setStampY(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Width (%)<input type="number" min="1" max="100" value={stampWidth} onChange={(event) => setStampWidth(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Height (%)<input type="number" min="1" max="100" value={stampHeight} onChange={(event) => setStampHeight(event.target.value)} disabled={busy} /></label>
        </div>
        <button className="studio-button" type="button" disabled={!activeFile || !stampFile || busy || [stampX,stampY,stampWidth,stampHeight].some((v) => !/^\\d+(\\.\\d+)?$/.test(v))} onClick={() => runPdfOperation("Image stamp", "stamped", () => addImageStamp(activeFile!, stampFile!, pageRange, {x:Number(stampX),y:Number(stampY),width:Number(stampWidth),height:Number(stampHeight)}))}>Apply image stamp</button>
      </div>}

      {tab === "annotation" && <div className="studio-tool-panel">
        <h3>Text boxes and shape annotations</h3>
        <p>Add vector marks to selected pages. Coordinates and sizes are percentages of each page; the original page remains underneath the new annotation.</p>
        <label className="studio-field">Pages<input value={pageRange} onChange={(event) => setPageRange(event.target.value)} placeholder="all or 1, 3-5" disabled={!activeFile || busy} /></label>
        <div className="studio-separator" />
        <h3>Add a text box</h3>
        <label className="studio-field">Text<textarea rows={3} maxLength={2000} value={boxText} onChange={(event) => setBoxText(event.target.value)} disabled={!activeFile || busy} placeholder="Write a note to place on the selected pages." /></label>
        <div className="studio-action-row">
          <label className="studio-field">X from left (%)<input type="number" min="0" max="100" value={boxX} onChange={(event) => setBoxX(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Y from top (%)<input type="number" min="0" max="100" value={boxY} onChange={(event) => setBoxY(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Width (%)<input type="number" min="1" max="100" value={boxWidth} onChange={(event) => setBoxWidth(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Font size (pt)<input type="number" min="6" max="48" value={boxFontSize} onChange={(event) => setBoxFontSize(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Text colour<input type="color" value={boxColor} onChange={(event) => setBoxColor(event.target.value)} disabled={busy} /></label>
        </div>
        <button className="studio-button" type="button" disabled={!activeFile || busy || !boxText.trim() || [boxX,boxY,boxWidth,boxFontSize].some((v) => !/^\\d+(\\.\\d+)?$/.test(v))} onClick={() => runPdfOperation("Text box", "with-text-box", () => addTextBox(activeFile!, boxText, pageRange, {x:Number(boxX),y:Number(boxY),width:Number(boxWidth)}, Number(boxFontSize), boxColor))}>Place text box</button>
        <div className="studio-separator" />
        <h3>Add a shape or line</h3>
        <div className="studio-action-row">
          <label className="studio-field">Shape<select value={annotationKind} onChange={(event) => setAnnotationKind(event.target.value as typeof annotationKind)} disabled={busy}><option value="rectangle">Rectangle</option><option value="ellipse">Oval</option><option value="line">Diagonal line</option><option value="underline">Underline</option><option value="strike">Strike-through</option></select></label>
          <label className="studio-field">Colour<input type="color" value={annotationColor} onChange={(event) => setAnnotationColor(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Stroke (pt)<input type="number" min="0.5" max="20" step="0.5" value={annotationBorder} onChange={(event) => setAnnotationBorder(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Fill opacity<input type="number" min="0" max="0.8" step="0.05" value={annotationOpacity} onChange={(event) => setAnnotationOpacity(event.target.value)} disabled={busy} /></label>
        </div>
        <div className="studio-action-row">
          <label className="studio-field">X from left (%)<input type="number" min="0" max="100" value={annotationX} onChange={(event) => setAnnotationX(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Y from top (%)<input type="number" min="0" max="100" value={annotationY} onChange={(event) => setAnnotationY(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Width (%)<input type="number" min="1" max="100" value={annotationWidth} onChange={(event) => setAnnotationWidth(event.target.value)} disabled={busy} /></label>
          <label className="studio-field">Height (%)<input type="number" min="1" max="100" value={annotationHeight} onChange={(event) => setAnnotationHeight(event.target.value)} disabled={busy} /></label>
        </div>
        <button className="studio-button secondary" type="button" disabled={!activeFile || busy || [annotationX,annotationY,annotationWidth,annotationHeight,annotationBorder,annotationOpacity].some((v) => !/^\\d+(\\.\\d+)?$/.test(v))} onClick={() => runPdfOperation("Shape annotation", "annotated", () => addShapeOverlay(activeFile!, pageRange, annotationKind, {x:Number(annotationX),y:Number(annotationY),width:Number(annotationWidth),height:Number(annotationHeight)}, annotationColor, Number(annotationBorder), Number(annotationOpacity)))}>Add shape</button>
        <p className="studio-hint">Text uses the built-in Helvetica font and supports Latin/Western characters. These are page-content overlays, not movable PDF comment annotations after export.</p>
      </div>}

      {tab === "rotate" && <div className="studio-tool-panel">
        <h3>Rotate PDF pages</h3>
        <p>Rotate the selected pages clockwise. Enter <code>all</code> or a page range.</p>
        <label className="studio-field">Pages
          <input value={pageRange} onChange={(event) => setPageRange(event.target.value)} placeholder="all or 1, 3-5" disabled={!activeFile || busy} />
        </label>
        <label className="studio-field">Rotation
          <select value={rotation} onChange={(event) => setRotation(Number(event.target.value) as 90 | 180 | 270)} disabled={!activeFile || busy}>
            <option value={90}>90° clockwise</option><option value={180}>180°</option><option value={270}>270° clockwise</option>
          </select>
        </label>
        <button className="studio-button" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("Page rotation", "rotated", () => rotatePages(activeFile!, pageRange, rotation))}>Rotate selected pages</button>
      </div>}

      {tab === "merge" && <div className="studio-tool-panel">
        <h3>Combine PDF files</h3>
        <p>Add at least two PDF files above. Their current order in the file list becomes the order in the merged document.</p>
        <div className="studio-merge-list">
          {files.map((file, index) => <div key={file.name + file.lastModified + index}><span>{index + 1}. {file.name}</span><small>{formatBytes(file.size)}</small></div>)}
        </div>
        <button className="studio-button" type="button" disabled={files.length < 2 || busy} onClick={() => runPdfOperation("PDF merge", "merged", () => mergePdfs(files))}>Merge {files.length} PDFs</button>
        <p className="studio-hint">Local limits: up to 20 input files, 100 MB combined and 500 output pages.</p>
      </div>}

      {tab === "edit" && <div className="studio-tool-panel">
        <h3>Add text or watermark overlays</h3>
        <p>These actions place new text over the selected pages. They do not rewrite or erase the original page content.</p>
        <label className="studio-field">Pages
          <input value={pageRange} onChange={(event) => setPageRange(event.target.value)} placeholder="all or 1, 3-5" disabled={!activeFile || busy} />
        </label>
        <label className="studio-field">Watermark text
          <input maxLength={80} value={watermark} onChange={(event) => setWatermark(event.target.value)} disabled={!activeFile || busy} />
        </label>
        <button className="studio-button" type="button" disabled={!activeFile || busy || !watermark.trim()} onClick={() => runPdfOperation("Watermark", "watermarked", () => addWatermark(activeFile!, watermark, pageRange))}>Add watermark</button>
        <div className="studio-separator" />
        <label className="studio-field">Text note
          <textarea rows={3} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Type a short note to place at the top of selected pages." disabled={!activeFile || busy} />
        </label>
        <button className="studio-button secondary" type="button" disabled={!activeFile || busy || !note.trim()} onClick={() => runPdfOperation("Text overlay", "with-note", () => addTextNote(activeFile!, note, pageRange))}>Add text note</button>
        <p className="studio-hint">Overlay text currently uses built-in PDF fonts with Western/Latin character support. Full Unicode font embedding is a separate step.</p>
      </div>}

    {tab === "number" && <div className="studio-tool-panel"><h3>Automatic page numbering</h3><p>Add clean page numbers to every page. Biblora creates a new copy.</p><label className="studio-field">Start numbering at<input type="number" min="1" max="999999" value={numberStart} onChange={(event) => setNumberStart(event.target.value)} disabled={!activeFile || busy} /></label><label className="studio-field">Position<select value={numberPosition} onChange={(event) => setNumberPosition(event.target.value as typeof numberPosition)} disabled={!activeFile || busy}><option value="bottom-center">Bottom · center</option><option value="bottom-right">Bottom · right</option><option value="top-right">Top · right</option></select></label><button className="studio-button" type="button" disabled={!activeFile || busy || !/^[1-9][0-9]{0,5}$/.test(numberStart)} onClick={() => runPdfOperation("Page numbering", "numbered", () => addPageNumbers(activeFile!, numberPosition, Number(numberStart)))}>Add page numbers</button></div>}

    {tab === "highlight" && <div className="studio-tool-panel"><h3>Highlight selected pages</h3><p>Add a transparent review band to selected pages. Precise text-selection annotation is a separate advanced canvas feature.</p><label className="studio-field">Pages<input value={pageRange} onChange={(event) => setPageRange(event.target.value)} placeholder="all or 1, 3-5" disabled={!activeFile || busy} /></label><label className="studio-field">Highlight colour<select value={highlightColor} onChange={(event) => setHighlightColor(event.target.value as typeof highlightColor)} disabled={!activeFile || busy}><option value="yellow">Yellow</option><option value="blue">Blue</option><option value="green">Green</option></select></label><button className="studio-button" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("Highlight overlay", "highlighted", () => highlightPages(activeFile!, pageRange, highlightColor))}>Apply highlight band</button></div>}

    {tab === "metadata" && <div className="studio-tool-panel"><h3>Edit document properties</h3><p>Update searchable PDF metadata without changing visible page content.</p><label className="studio-field">Document title<input value={metaTitle} onChange={(event) => setMetaTitle(event.target.value)} maxLength={200} disabled={!activeFile || busy} /></label><label className="studio-field">Author<input value={metaAuthor} onChange={(event) => setMetaAuthor(event.target.value)} maxLength={120} disabled={!activeFile || busy} /></label><label className="studio-field">Subject<input value={metaSubject} onChange={(event) => setMetaSubject(event.target.value)} maxLength={300} disabled={!activeFile || busy} /></label><label className="studio-field">Keywords (comma separated)<input value={metaKeywords} onChange={(event) => setMetaKeywords(event.target.value)} maxLength={500} disabled={!activeFile || busy} /></label><button className="studio-button" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("Metadata update", "metadata-edited", () => updatePdfMetadata(activeFile!, { title: metaTitle, author: metaAuthor, subject: metaSubject, keywords: metaKeywords }))}>Save document properties</button></div>}

      {tab === "create" && <div className="studio-tool-panel">
        <h3>Create a new PDF</h3>
        <label className="studio-field">Create from JPG / PNG images
          <input type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" multiple onChange={addImageFiles} disabled={busy} />
        </label>
        {imageFiles.length > 0 && <div className="file-meta">{imageFiles.length} image(s) selected · {formatBytes(imageFiles.reduce((sum, file) => sum + file.size, 0))}</div>}
        <button className="studio-button" type="button" disabled={!imageFiles.length || busy} onClick={runImageCreate}>Create PDF from images</button>
        <div className="studio-separator" />
        <label className="studio-field">Document title
          <input maxLength={120} value={documentTitle} onChange={(event) => setDocumentTitle(event.target.value)} disabled={busy} />
        </label>
        <label className="studio-field">Text content
          <textarea rows={7} maxLength={100000} value={documentText} onChange={(event) => setDocumentText(event.target.value)} placeholder="Write or paste your document text here…" disabled={busy} />
        </label>
        <button className="studio-button secondary" type="button" disabled={busy || !documentText.trim()} onClick={runTextCreate}>Create PDF from text</button>
        <p className="studio-hint">Image-to-PDF supports JPG and PNG. Text-to-PDF currently uses built-in Latin/Western fonts; Bengali and other Unicode font embedding is not included yet.</p>
      </div>}

      {tab === "optimize" && <div className="studio-tool-panel">
        <h3>Optimize PDF structure</h3>
        <p>Re-save the PDF using object streams. This may reduce structural overhead, but it does not recompress embedded photographs or scanned page images. The output may be similar in size or larger.</p>
        <button className="studio-button" type="button" disabled={!activeFile || busy} onClick={() => runPdfOperation("PDF optimization", "optimized", () => optimizePdf(activeFile!))}>Optimize current PDF</button>
      </div>}

      {busy && <div className="studio-progress" role="status"><span className="studio-spinner" />Processing locally in this browser. Keep this tab open until the file is ready.</div>}
      {error && <p className="studio-error" role="alert">{error}</p>}
      {message && <p className="studio-success" role="status">{message}</p>}
    </section>

    <section className="studio-tools">
      <div className="studio-kicker">FEATURE STATUS</div><h2>What is ready today</h2>
      <div className="tool-grid">
        <article className="tool-card"><div className="tool-icon">▤</div><h3>Merge & split</h3><p>Combine PDFs or export a selected page range.</p><small className="ready">Available locally</small></article>
        <article className="tool-card"><div className="tool-icon">◫</div><h3>Organize & rotate</h3><p>Delete pages, reorder the full document or rotate selected pages.</p><small className="ready">Available locally</small></article>
        <article className="tool-card"><div className="tool-icon">✎</div><h3>Text & watermark</h3><p>Overlay short notes and watermark text on chosen pages.</p><small className="ready">Available locally</small></article>
        <article className="tool-card"><div className="tool-icon">№</div><h3>Page numbering & metadata</h3><p>Number every page and update title, author, subject and keywords.</p><small className="ready">Available locally</small></article><article className="tool-card"><div className="tool-icon">＋</div><h3>Create PDF</h3><p>Create PDFs from JPG/PNG images or Latin/Western text.</p><small className="ready">Available locally</small></article>
        <article className="tool-card"><div className="tool-icon">⇩</div><h3>Structure optimize</h3><p>Re-save using PDF object streams; image recompression is not included.</p><small className="ready">Available locally</small></article>
        <article className="tool-card"><div className="tool-icon">✧</div><h3>Highlight overlay</h3><p>Add transparent review bands to selected pages.</p><small className="ready">Available locally</small></article><article className="tool-card"><div className="tool-icon">文</div><h3>AI translation</h3><p>Page-by-page translation after the separate engine is connected.</p><small>Engine connection pending</small></article>
        <article className="tool-card"><div className="tool-icon">⌕</div><h3>OCR</h3><p>Recognize text in scanned pages with a validated OCR pipeline.</p><small>In development</small></article>
        <article className="tool-card"><div className="tool-icon">⇄</div><h3>PDF to images / text</h3><p>Page rendering and searchable text export need a dedicated export pipeline.</p><small>In development</small></article>
      </div>
    </section>

    <footer className="studio-footer"><Link href="/">← Back to Biblora Library</Link><span>One World. Endless Books.</span></footer>

    <style jsx>{`
      .studio{--teal:#80e7d7;--muted:#a4a8c1;max-width:1160px;width:calc(100% - 40px);margin:auto;color:#f7f5ff;padding-bottom:50px}
      .studio-top{height:76px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #ffffff1b}
      .studio-brand{font-size:24px;font-weight:800;letter-spacing:-1px}.studio-brand span{color:var(--teal)}
      .studio-top nav{display:flex;gap:22px;color:#c1c4d8;font-size:14px}.studio-top nav span{color:var(--teal)}
      .studio-hero{padding:62px 0 28px}.studio-kicker{font-size:11px;letter-spacing:2.5px;color:var(--teal);font-weight:800}
      .studio-hero h1{font:600 clamp(42px,7vw,68px)/1.05 'Playfair Display',serif;margin:14px 0}
      .studio-hero p,.studio-tool-panel p,.studio-tools>p{color:var(--muted);line-height:1.7;max-width:760px}
      .studio-privacy{margin-top:20px;padding:14px 16px;background:#102c32;border:1px solid #80e7d744;border-radius:12px;color:#c8f4ed;font-size:13px;line-height:1.6}
      .studio-upload,.studio-workspace,.studio-preview{background:#111a31;border:1px solid #ffffff1b;border-radius:20px;padding:26px;margin:22px 0}
      .studio-upload{text-align:center;border-style:dashed;padding:34px 20px}.upload-symbol{width:52px;height:52px;border-radius:16px;background:#80e7d71c;color:var(--teal);display:grid;place-items:center;font-size:28px;margin:0 auto 14px}
      .studio-upload h2,.studio-workspace>h2,.studio-tools h2,.studio-preview h2{font:600 26px 'Playfair Display',serif;margin:8px 0}
      .studio-upload p{color:var(--muted);overflow-wrap:anywhere}
      #studio-files{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
      .studio-upload-actions{display:flex;justify-content:center;align-items:center;gap:10px;flex-wrap:wrap}
      .studio-button{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:11px 20px;border-radius:999px;background:var(--teal);color:#081522;font-weight:800;border:0;cursor:pointer;margin-top:10px}
      .studio-button:disabled{opacity:.5;cursor:not-allowed}.studio-button.secondary{background:#ffffff12;color:#fff;border:1px solid #ffffff30}
      .studio-file-list{max-width:760px;margin:20px auto 0;text-align:left}
      .studio-file-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid #ffffff16;font-size:13px;overflow-wrap:anywhere}
      .studio-file-row small{display:block;color:var(--muted);margin-top:3px}.file-meta{font-size:12px;color:var(--muted);margin-top:12px}
      .studio-section-heading{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:16px}
      .studio-preview iframe{width:100%;height:70vh;border:0;border-radius:12px;background:#fff}
      .studio-tabs{display:flex;gap:8px;overflow-x:auto;padding:6px 0 14px;margin-top:18px}
      .studio-tab{flex:0 0 auto;min-height:42px;padding:9px 14px;border-radius:999px;border:1px solid #ffffff28;background:#ffffff08;color:#d6d8e7;font:inherit;cursor:pointer}
      .studio-tab.selected{background:#80e7d71c;border-color:var(--teal);color:var(--teal)}
      .studio-tool-panel{padding:20px;background:#090d1f;border:1px solid #ffffff16;border-radius:15px}
      .studio-tool-panel h3{font-size:18px;margin:0 0 8px}.studio-tool-panel p{font-size:13px}
      .studio-field{display:grid;gap:8px;margin:16px 0;font-size:13px;color:#d8d9e6}
      .studio-field input,.studio-field select,.studio-field textarea{width:100%;min-height:46px;padding:11px 13px;border-radius:10px;border:1px solid #ffffff30;background:#111a31;color:#fff;font:inherit}
      .studio-field textarea{resize:vertical;line-height:1.6}
      .studio-action-row{display:flex;gap:10px;flex-wrap:wrap}
      .studio-separator{height:1px;background:#ffffff1b;margin:22px 0}
      .studio-merge-list{margin:16px 0;border-top:1px solid #ffffff16}
      .studio-merge-list>div{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #ffffff16;font-size:13px}
      .studio-merge-list small{color:var(--muted);white-space:nowrap}
      .studio-hint{font-size:12px!important;color:#a4a8c1!important;margin-top:12px}
      .studio-progress{display:flex;align-items:center;gap:10px;margin-top:18px;color:#d4efe9;font-size:13px}
      .studio-spinner{width:17px;height:17px;border:2px solid #80e7d744;border-top-color:var(--teal);border-radius:50%;animation:studio-spin .8s linear infinite}
      @keyframes studio-spin{to{transform:rotate(360deg)}}
      .studio-error,.studio-success{padding:12px 14px;border-radius:10px;font-size:13px;line-height:1.6;margin-top:16px}
      .studio-error{background:#351b25;color:#ffc0c7;border:1px solid #ffb6c344}
      .studio-success{background:#102c32;color:#c8f4ed;border:1px solid #80e7d744}
      .studio-tools{padding:38px 0}.tool-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-top:22px}
      .tool-card{padding:20px;border:1px solid #ffffff1b;background:linear-gradient(145deg,#182541,#10172b);border-radius:16px;min-width:0}
      .tool-icon{width:40px;height:40px;display:grid;place-items:center;border-radius:12px;background:#80e7d71c;color:var(--teal);font-size:20px}
      .tool-card h3{font-size:16px;margin:14px 0 8px}.tool-card p{font-size:13px;line-height:1.6;color:var(--muted);min-height:62px}
      .tool-card small{color:var(--teal);font-size:11px}.tool-card small.ready{color:#9ee7c5}
      .studio-footer{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #ffffff1b;padding-top:24px;color:var(--muted);font-size:13px}
      .text-button{border:0;background:transparent;color:var(--teal);font:inherit;text-decoration:underline;cursor:pointer}
      @media(max-width:760px){.studio{width:calc(100% - 28px)}.studio-top{height:auto;min-height:68px;flex-wrap:wrap;gap:12px;padding:14px 0}.studio-top nav{width:100%;justify-content:space-between;gap:8px;font-size:13px}.studio-hero{padding:42px 0 20px}.studio-upload,.studio-workspace,.studio-preview{padding:18px}.tool-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.tool-card{padding:15px}.tool-card p{min-height:90px}.studio-preview iframe{height:60vh}}
      @media(max-width:420px){.tool-grid{grid-template-columns:1fr}.tool-card p{min-height:0}.studio-footer{flex-direction:column}.studio-file-row{align-items:flex-start}}
      @media(prefers-reduced-motion:reduce){.studio-spinner{animation:none}}
    `}</style>
  </main>;
}
