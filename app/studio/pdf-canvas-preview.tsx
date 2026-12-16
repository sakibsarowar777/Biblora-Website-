"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  file: File;
  onDocumentLoaded?: (pages: number) => void;
};

type PdfPage = {
  getViewport: (options: { scale: number }) => { width: number; height: number };
  render: (options: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void>; cancel: () => void };
};

type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
};

export default function PdfCanvasPreview({ file, onDocumentLoaded }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const passwordUpdateRef = useRef<((password: string) => void) | null>(null);
  const loadedCallbackRef = useRef(onDocumentLoaded);
  const documentRef = useRef<PdfDocument | null>(null);

  const [pdfDocument, setPdfDocument] = useState<PdfDocument | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [error, setError] = useState("");
  const [nativeViewerUrl, setNativeViewerUrl] = useState("");
  const [useNativeFallback, setUseNativeFallback] = useState(false);

  useEffect(() => { loadedCallbackRef.current = onDocumentLoaded; }, [onDocumentLoaded]);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setNativeViewerUrl(url);
    setUseNativeFallback(false);
    return () => {
      URL.revokeObjectURL(url);
      setNativeViewerUrl("");
    };
  }, [file]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { promise: Promise<PdfDocument>; destroy: () => Promise<void>; onPassword?: (update: (password: string) => void, reason: number) => void } | null = null;
    const oldDocument = documentRef.current;
    documentRef.current = null;
    setPdfDocument(null);
    setPageNumber(1);
    setLoading(true);
    setNeedsPassword(false);
    setPassword("");
    setPasswordMessage("");
    setError("");
    setUseNativeFallback(false);
    passwordUpdateRef.current = null;
    void oldDocument?.destroy();

    async function openPdf() {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        if (cancelled) return;
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (cancelled) return;
        const task = pdfjs.getDocument({
          data: bytes,
          cMapUrl: "/pdf-assets/cmaps/",
          cMapPacked: true,
          standardFontDataUrl: "/pdf-assets/standard_fonts/",
          wasmUrl: "/pdf-assets/wasm/",
          useSystemFonts: true,
          enableXfa: true,
        });
        loadingTask = task as unknown as typeof loadingTask;
        task.onPassword = (updatePassword: (password: string) => void, reason: number) => {
          if (cancelled) return;
          passwordUpdateRef.current = updatePassword;
          setLoading(false);
          setNeedsPassword(true);
          setPasswordMessage(reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD
            ? "That password did not work. Check it and try again."
            : "This PDF needs its current password before it can be opened.");
        };
        const document = await task.promise as unknown as PdfDocument;
        if (cancelled) {
          await document.destroy();
          return;
        }
        documentRef.current = document;
        setPdfDocument(document);
        setLoading(false);
        setNeedsPassword(false);
        loadedCallbackRef.current?.(document.numPages);
      } catch (caught) {
        if (cancelled) return;
        setLoading(false);
        const name = caught instanceof Error ? caught.name : "";
        if (name === "PasswordException") {
          setNeedsPassword(true);
          setPasswordMessage("Enter the current password for this PDF.");
        } else if (name === "InvalidPDFException") {
          setError("Biblora's PDF reader could not parse this file. Try the device's built-in PDF viewer below, or use Security & repair for a damaged file.");
          setUseNativeFallback(true);
        } else if (name === "MissingPDFException") {
          setError("The selected PDF data could not be found. Re-select the file and try again.");
        } else {
          setError(caught instanceof Error
            ? "The built-in reader could not open this PDF: " + caught.message
            : "This PDF could not be opened in the built-in reader.");
          setUseNativeFallback(true);
        }
      }
    }

    void openPdf();
    return () => {
      cancelled = true;
      passwordUpdateRef.current = null;
      if (loadingTask) void loadingTask.destroy();
      const current = documentRef.current;
      documentRef.current = null;
      if (current) void current.destroy();
    };
  }, [file]);

  useEffect(() => {
    const currentDocument = pdfDocument;
    if (currentDocument === null || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: { promise: Promise<void>; cancel: () => void } | null = null;

    async function renderPage(documentToRender: PdfDocument) {
      try {
        const page = await documentToRender.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const availableWidth = Math.max(280, (containerRef.current?.clientWidth ?? 860) - 24);
        const fitScale = Math.min(1.4, availableWidth / baseViewport.width);
        const scale = Math.max(0.4, fitScale * zoom);
        // Keep large-format/scanned PDFs within a safe canvas budget on phones.
        const requestedPixelRatio = Math.min(1.5, window.devicePixelRatio || 1);
        const pagePixelWidth = baseViewport.width * scale;
        const pagePixelHeight = baseViewport.height * scale;
        const maxCanvasPixels = 12_000_000;
        const maxCanvasDimension = 8192;
        const memoryRatio = Math.sqrt(maxCanvasPixels / Math.max(1, pagePixelWidth * pagePixelHeight));
        const edgeRatio = maxCanvasDimension / Math.max(pagePixelWidth, pagePixelHeight, 1);
        const pixelRatio = Math.max(0.1, Math.min(requestedPixelRatio, memoryRatio, edgeRatio));
        const viewport = page.getViewport({ scale: scale * pixelRatio });
        const canvas = canvasRef.current;
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = Math.round(viewport.width / pixelRatio) + "px";
        canvas.style.height = Math.round(viewport.height / pixelRatio) + "px";
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("The browser could not create a PDF canvas.");
        renderTask = page.render({ canvasContext: context, viewport });
        await renderTask.promise;
      } catch (caught) {
        if (!cancelled && !(caught instanceof Error && caught.name === "RenderingCancelledException")) {
          setError(caught instanceof Error ? caught.message : "This PDF page could not be rendered.");
          setUseNativeFallback(true);
        }
      }
    }

    void renderPage(currentDocument);
    return () => {
      cancelled = true;
      try { renderTask?.cancel(); } catch { /* A finished render needs no cancellation. */ }
    };
  }, [pdfDocument, pageNumber, zoom]);

  function submitPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password.trim() || !passwordUpdateRef.current) return;
    const updatePassword = passwordUpdateRef.current;
    passwordUpdateRef.current = null;
    setLoading(true);
    setNeedsPassword(false);
    setPasswordMessage("");
    updatePassword(password);
    setPassword("");
  }

  return (
    <section className="pdf-canvas-preview" ref={containerRef}>
      <div className="pdf-preview-toolbar">
        <div>
          <strong>PDF reader preview</strong>
          {pdfDocument && <span>{pdfDocument.numPages.toLocaleString()} pages</span>}
        </div>
        {pdfDocument && <div className="pdf-preview-controls">
          <button type="button" onClick={() => setZoom((value) => Math.max(0.65, Number((value - 0.15).toFixed(2))))} aria-label="Zoom out">−</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((value) => Math.min(2.2, Number((value + 0.15).toFixed(2))))} aria-label="Zoom in">+</button>
          <button type="button" onClick={() => setPageNumber((value) => Math.max(1, value - 1))} disabled={pageNumber <= 1}>Previous</button>
          <span>Page {pageNumber} / {pdfDocument.numPages}</span>
          <button type="button" onClick={() => setPageNumber((value) => Math.min(pdfDocument.numPages, value + 1))} disabled={pageNumber >= pdfDocument.numPages}>Next</button>
        </div>}
      </div>

      {loading && <p className="pdf-preview-status" role="status">Opening and checking this PDF locally…</p>}
      {needsPassword && <form className="pdf-password-form" onSubmit={submitPassword}>
        <label>
          PDF password
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" placeholder="Enter the current PDF password" />
        </label>
        <button type="submit" disabled={!password.trim()}>Open PDF</button>
        <p>{passwordMessage}</p>
        <small>The password is used only in this browser. Biblora does not upload this file or password.</small>
      </form>}
      {error && <p className="pdf-preview-error" role="alert">{error}</p>}
      {pdfDocument && <div className="pdf-canvas-stage">
        <canvas ref={canvasRef} aria-label={"PDF page " + pageNumber} />
      </div>}
      {useNativeFallback && nativeViewerUrl && !needsPassword && <div className="pdf-native-fallback">
        <div>
          <strong>Try your device's PDF viewer</strong>
          <p>Some PDFs use features that the built-in Biblora reader cannot render. Open the original file with your browser or another PDF app.</p>
          <a href={nativeViewerUrl} target="_blank" rel="noopener noreferrer">Open PDF in a new tab</a>
        </div>
        <iframe src={nativeViewerUrl} title="Device PDF viewer fallback" />
      </div>}

      <style jsx>{`
        .pdf-canvas-preview{border:1px solid #ffffff20;border-radius:14px;background:#080c18;padding:12px;min-width:0;overflow:hidden}
        .pdf-preview-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px;color:#e9edf5;font-size:13px}
        .pdf-preview-toolbar>div:first-child{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
        .pdf-preview-toolbar span{color:#a4a8c1;font-size:12px}
        .pdf-preview-controls{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
        .pdf-preview-controls button,.pdf-password-form button{min-height:38px;padding:7px 11px;border:1px solid #ffffff30;border-radius:9px;background:#ffffff10;color:#fff;font:inherit}
        .pdf-preview-controls button:disabled,.pdf-password-form button:disabled{opacity:.4}
        .pdf-preview-controls button:focus-visible,.pdf-password-form button:focus-visible{outline:2px solid #80e7d7;outline-offset:2px}
        .pdf-canvas-stage{display:grid;place-items:start center;overflow:auto;max-width:100%;padding:8px 0}
        .pdf-canvas-stage canvas{display:block;max-width:100%;height:auto;background:#fff;box-shadow:0 10px 36px #0008}
        .pdf-preview-status{color:#c8f4ed;font-size:13px}
        .pdf-preview-error{padding:12px;border:1px solid #ffb6c344;border-radius:10px;background:#351b25;color:#ffc0c7;font-size:13px;line-height:1.6}
        .pdf-native-fallback{display:grid;gap:12px;margin-top:14px;min-width:0}
        .pdf-native-fallback>div{padding:13px;border:1px solid #80e7d744;border-radius:10px;background:#10202a}
        .pdf-native-fallback strong{color:#d9fff7;font-size:13px}
        .pdf-native-fallback p{margin:6px 0 10px;color:#b8c5d2;font-size:12px;line-height:1.6}
        .pdf-native-fallback a{color:#80e7d7;text-decoration:underline;font-size:13px}
        .pdf-native-fallback iframe{width:100%;height:min(78vh,900px);border:1px solid #ffffff28;border-radius:10px;background:#fff}
        .pdf-password-form{display:grid;gap:10px;max-width:500px;padding:16px;border:1px solid #80e7d755;border-radius:12px;background:#10202a}
        .pdf-password-form label{display:grid;gap:7px;font-size:13px;color:#e3f6f2}
        .pdf-password-form input{min-height:44px;width:100%;padding:10px 12px;border:1px solid #ffffff35;border-radius:9px;background:#080c18;color:white;font:inherit}
        .pdf-password-form button{justify-self:start;background:#80e7d7;color:#081522;border:0;font-weight:700;padding:8px 18px}
        .pdf-password-form p,.pdf-password-form small{margin:0;color:#f1d7a2;font-size:12px;line-height:1.5}
        .pdf-password-form small{color:#aab7be}
        @media(max-width:560px){.pdf-preview-toolbar{align-items:flex-start}.pdf-preview-controls{gap:5px}.pdf-preview-controls button{font-size:12px;padding:7px 9px}}
      `}</style>
    </section>
  );
}
