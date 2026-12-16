"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Props = {
  file: File;
  onDocumentLoaded?: (pages: number) => void;
};

type Viewport = { width: number; height: number };
type RenderTask = { promise: Promise<void>; cancel: () => void };
type PdfPage = {
  getViewport: (options: { scale: number; rotation?: number }) => Viewport;
  render: (options: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => RenderTask;
  getTextContent?: () => Promise<{ items: Array<{ str?: string }> }>;
};
type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPage>;
  destroy: () => Promise<void>;
};

type FitMode = "width" | "page" | "actual";
type ViewMode = "page" | "flow";
type Rotation = 0 | 90 | 180 | 270;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function safePixelRatio(width: number, height: number, requested: number) {
  const maxPixels = 9_000_000;
  const maxEdge = 8192;
  const memoryScale = Math.sqrt(maxPixels / Math.max(1, width * height));
  const edgeScale = maxEdge / Math.max(width, height, 1);
  return Math.max(0.1, Math.min(requested, memoryScale, edgeScale));
}

function PdfThumbnail({
  document,
  pageNumber,
  active,
  onSelect,
}: {
  document: PdfDocument;
  pageNumber: number;
  active: boolean;
  onSelect: (page: number) => void;
}) {
  const wrapperRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;
    let started = false;

    const render = async () => {
      if (started) return;
      started = true;
      try {
        const page = await document.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(76 / base.width, 96 / base.height);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) return;
        renderTask = page.render({ canvasContext: context, viewport });
        await renderTask.promise;
        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setReady(false);
      }
    };

    if (typeof IntersectionObserver === "undefined") {
      void render();
    } else {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void render();
          observer.disconnect();
        }
      }, { rootMargin: "160px" });
      observer.observe(wrapper);
      return () => {
        cancelled = true;
        observer.disconnect();
        try { renderTask?.cancel(); } catch { /* Ignore completed render tasks. */ }
      };
    }

    return () => {
      cancelled = true;
      try { renderTask?.cancel(); } catch { /* Ignore completed render tasks. */ }
    };
  }, [document, pageNumber]);

  return (
    <button
      ref={wrapperRef}
      type="button"
      className={active ? "pdf-thumb active" : "pdf-thumb"}
      aria-current={active ? "page" : undefined}
      aria-label={"Go to page " + pageNumber}
      onClick={() => onSelect(pageNumber)}
    >
      <span className="pdf-thumb-paper">
        <canvas ref={canvasRef} className={ready ? "ready" : ""} />
        {!ready && <span className="pdf-thumb-placeholder">▤</span>}
      </span>
      <span className="pdf-thumb-number">{pageNumber}</span>
    </button>
  );
}

function PdfFlowPage({
  document,
  pageNumber,
  rootElement,
  zoom,
  rotation,
  onVisible,
  onError,
}: {
  document: PdfDocument;
  pageNumber: number;
  rootElement: HTMLDivElement | null;
  zoom: number;
  rotation: Rotation;
  onVisible: (page: number) => void;
  onError: (message: string) => void;
}) {
  const wrapperRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [inRange, setInRange] = useState(false);
  const [aspect, setAspect] = useState(0.72);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !rootElement) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          setInRange(true);
          const bounds = entry.rootBounds;
          if (bounds) {
            const activeBandTop = bounds.top + bounds.height * 0.2;
            const activeBandBottom = bounds.top + bounds.height * 0.72;
            if (entry.boundingClientRect.bottom > activeBandTop && entry.boundingClientRect.top < activeBandBottom) {
              onVisible(pageNumber);
            }
          }
        } else {
          setInRange(false);
        }
      }
    }, { root: rootElement, rootMargin: "650px 0px", threshold: 0 });
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [rootElement, pageNumber, onVisible]);

  useEffect(() => {
    if (!inRange || !canvasRef.current || !rootElement) return;
    const scrollRoot = rootElement;
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    async function render() {
      setRendered(false);
      try {
        const page = await document.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const base = page.getViewport({ scale: 1, rotation });
        setAspect(base.width / Math.max(1, base.height));
        const availableWidth = Math.max(260, scrollRoot.clientWidth - 42);
        const fitScale = availableWidth / base.width;
        const scale = clamp(fitScale * zoom, 0.35, 2.8);
        const requestedRatio = Math.min(1.25, window.devicePixelRatio || 1);
        const ratio = safePixelRatio(base.width * scale, base.height * scale, requestedRatio);
        const viewport = page.getViewport({ scale: scale * ratio, rotation });
        const canvas = canvasRef.current;
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = Math.round(viewport.width / ratio) + "px";
        canvas.style.height = Math.round(viewport.height / ratio) + "px";
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("This browser could not create a PDF canvas.");
        renderTask = page.render({ canvasContext: context, viewport });
        await renderTask.promise;
        if (!cancelled) setRendered(true);
      } catch (caught) {
        if (!cancelled && !(caught instanceof Error && caught.name === "RenderingCancelledException")) {
          onError(caught instanceof Error ? caught.message : "A page could not be rendered.");
        }
      }
    }
    void render();

    return () => {
      cancelled = true;
      try { renderTask?.cancel(); } catch { /* Ignore completed render tasks. */ }
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    };
  }, [document, pageNumber, rootElement, inRange, zoom, rotation, onError]);

  useEffect(() => {
    if (!inRange) setRendered(false);
  }, [inRange]);

  return (
    <article ref={wrapperRef} className="pdf-flow-page" style={{ aspectRatio: String(aspect) }}>
      <div className="pdf-flow-page-label"><span>PAGE {pageNumber}</span><span>{rendered ? "READY" : inRange ? "RENDERING" : "ON DEMAND"}</span></div>
      <canvas ref={canvasRef} aria-label={"PDF page " + pageNumber} />
      {!rendered && <div className="pdf-flow-placeholder"><span>▤</span><small>Page {pageNumber}</small></div>}
    </article>
  );
}

export default function PdfCanvasPreview({ file, onDocumentLoaded }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const passwordUpdateRef = useRef<((password: string) => void) | null>(null);
  const loadedCallbackRef = useRef(onDocumentLoaded);
  const documentRef = useRef<PdfDocument | null>(null);
  const [pdfDocument, setPdfDocument] = useState<PdfDocument | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState<FitMode>("width");
  const [rotation, setRotation] = useState<Rotation>(0);
  const [viewMode, setViewMode] = useState<ViewMode>("page");
  const [showThumbnails, setShowThumbnails] = useState(true);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [error, setError] = useState("");
  const [nativeViewerUrl, setNativeViewerUrl] = useState("");
  const [useNativeFallback, setUseNativeFallback] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const [flowRoot, setFlowRoot] = useState<HTMLDivElement | null>(null);
  const [bookmarkedPages, setBookmarkedPages] = useState<number[]>([]);
  const [layoutVersion, setLayoutVersion] = useState(0);

  useEffect(() => { loadedCallbackRef.current = onDocumentLoaded; }, [onDocumentLoaded]);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setNativeViewerUrl(url);
    setUseNativeFallback(false);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: {
      promise: Promise<PdfDocument>;
      destroy: () => Promise<void>;
      onPassword?: (update: (password: string) => void, reason: number) => void;
    } | null = null;
    const oldDocument = documentRef.current;
    documentRef.current = null;
    setPdfDocument(null);
    setPageNumber(1);
    setPageInput("1");
    setZoom(1);
    setFitMode("width");
    setRotation(0);
    setViewMode("page");
    setBookmarkedPages([]);
    setLoading(true);
    setRendering(false);
    setNeedsPassword(false);
    setPassword("");
    setPasswordMessage("");
    setSearchMessage("");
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
          setError("The built-in reader could not parse this PDF. Try the device's viewer below or run Repair / normalize.");
          setUseNativeFallback(true);
        } else if (name === "MissingPDFException") {
          setError("The selected PDF data could not be found. Re-select the file and try again.");
        } else {
          setError(caught instanceof Error ? caught.message : "This PDF could not be opened in the browser.");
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
    if (currentDocument === null || !canvasRef.current || viewMode !== "page") return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    async function renderPage(documentToRender: PdfDocument) {
      setRendering(true);
      setError("");
      try {
        const page = await documentToRender.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const baseViewport = page.getViewport({ scale: 1, rotation });
        const availableWidth = Math.max(280, (containerRef.current?.clientWidth ?? 860) - (showThumbnails ? 292 : 44));
        const availableHeight = Math.max(360, Math.min(window.innerHeight * 0.72, 920) - 110);
        const widthScale = availableWidth / baseViewport.width;
        const pageScale = Math.min(widthScale, availableHeight / baseViewport.height);
        const baseScale = fitMode === "actual" ? 1 : fitMode === "page" ? pageScale : widthScale;
        const scale = clamp(baseScale * zoom, 0.35, 3.2);
        const requestedRatio = Math.min(1.5, window.devicePixelRatio || 1);
        const ratio = safePixelRatio(baseViewport.width * scale, baseViewport.height * scale, requestedRatio);
        const viewport = page.getViewport({ scale: scale * ratio, rotation });
        const canvas = canvasRef.current;
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = Math.round(viewport.width / ratio) + "px";
        canvas.style.height = Math.round(viewport.height / ratio) + "px";
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("The browser could not create a PDF canvas.");
        renderTask = page.render({ canvasContext: context, viewport });
        await renderTask.promise;
        if (!cancelled) setRendering(false);
      } catch (caught) {
        if (!cancelled && !(caught instanceof Error && caught.name === "RenderingCancelledException")) {
          setRendering(false);
          setError(caught instanceof Error ? caught.message : "This PDF page could not be rendered.");
          setUseNativeFallback(true);
        }
      }
    }

    void renderPage(currentDocument);
    return () => {
      cancelled = true;
      try { renderTask?.cancel(); } catch { /* Ignore completed render tasks. */ }
    };
  }, [pdfDocument, pageNumber, zoom, fitMode, rotation, showThumbnails, viewMode, layoutVersion]);

  useEffect(() => {
    const handleResize = () => setLayoutVersion((value) => value + 1);
    window.addEventListener("resize", handleResize, { passive: true });
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    setPageInput(String(pageNumber));
  }, [pageNumber]);

  const thumbnailPages = useMemo(() => {
    if (!pdfDocument) return [];
    const start = clamp(pageNumber - 4, 1, Math.max(1, pdfDocument.numPages - 8));
    const end = Math.min(pdfDocument.numPages, start + 8);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }, [pdfDocument, pageNumber]);

  const goToPage = useCallback((value: string) => {
    if (!pdfDocument) return;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > pdfDocument.numPages) {
      setPageInput(String(pageNumber));
      return;
    }
    setPageNumber(parsed);
    setViewMode("page");
  }, [pdfDocument, pageNumber]);

  const changeZoom = (amount: number) => {
    setFitMode("actual");
    setZoom((value) => clamp(Number((value + amount).toFixed(2)), 0.4, 3.2));
  };

  const toggleBookmark = () => {
    setBookmarkedPages((current) => current.includes(pageNumber)
      ? current.filter((page) => page !== pageNumber)
      : [...current, pageNumber].sort((a, b) => a - b));
  };

  const handleFlowError = useCallback((message: string) => {
    setError(message);
  }, []);

  const findText = async (direction: 1 | -1) => {
    if (!pdfDocument || !searchTerm.trim() || searchBusy) return;
    setSearchBusy(true);
    setSearchMessage("");
    try {
      const start = pageNumber;
      const total = pdfDocument.numPages;
      const query = searchTerm.trim().toLocaleLowerCase();
      for (let offset = 1; offset <= total; offset++) {
        const candidate = ((start - 1 + direction * (offset - 1) + total) % total) + 1;
        const page = await pdfDocument.getPage(candidate);
        if (!page.getTextContent) continue;
        const content = await page.getTextContent();
        const text = content.items.map((item) => item.str ?? "").join(" ").toLocaleLowerCase();
        if (text.includes(query)) {
          setPageNumber(candidate);
          setViewMode("page");
          setSearchMessage("Found on page " + candidate + " of " + total + ".");
          return;
        }
      }
      setSearchMessage("No text match found. Scanned/image-only pages may need OCR.");
    } catch (caught) {
      setSearchMessage(caught instanceof Error ? caught.message : "Text search could not be completed.");
    } finally {
      setSearchBusy(false);
    }
  };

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

  async function toggleFullscreen() {
    const element = containerRef.current;
    if (!element) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      setError("Fullscreen mode is not available in this browser.");
    }
  }

  return (
    <section className="pdf-studio-reader" ref={containerRef}>
      <div className="pdf-reader-topline">
        <div className="pdf-reader-filemark">PDF</div>
        <div className="pdf-reader-document">
          <strong>{file.name}</strong>
          <span>{pdfDocument ? pdfDocument.numPages.toLocaleString() + " pages" : "Preparing document"} · {(file.size / (1024 * 1024)).toFixed(2)} MB</span>
        </div>
        <div className="pdf-reader-state">
          <span className={loading ? "pdf-state-dot loading" : "pdf-state-dot"} />
          {loading ? "Opening" : needsPassword ? "Locked" : error ? "Needs attention" : "Ready"}
        </div>
      </div>

      <div className="pdf-reader-toolbar" aria-label="PDF preview controls">
        <div className="pdf-toolbar-group">
          <button type="button" className="pdf-control-button" onClick={() => setPageNumber((value) => Math.max(1, value - 1))} disabled={!pdfDocument || pageNumber <= 1} aria-label="Previous page">‹</button>
          <label className="pdf-page-jump">
            <span>PAGE</span>
            <input type="number" min="1" max={pdfDocument?.numPages ?? 1} value={pageInput} onChange={(event) => setPageInput(event.target.value)} onBlur={() => goToPage(pageInput)} onKeyDown={(event) => { if (event.key === "Enter") goToPage(pageInput); }} disabled={!pdfDocument} />
            <small>/ {pdfDocument?.numPages ?? "—"}</small>
          </label>
          <button type="button" className="pdf-control-button" onClick={() => setPageNumber((value) => Math.min(pdfDocument?.numPages ?? value, value + 1))} disabled={!pdfDocument || pageNumber >= pdfDocument.numPages} aria-label="Next page">›</button>
        </div>

        <div className="pdf-toolbar-group">
          <button type="button" className="pdf-control-button" onClick={() => changeZoom(-0.15)} disabled={!pdfDocument || zoom <= 0.4} aria-label="Zoom out">−</button>
          <span className="pdf-zoom-label">{Math.round(zoom * 100)}%</span>
          <button type="button" className="pdf-control-button" onClick={() => changeZoom(0.15)} disabled={!pdfDocument || zoom >= 3.2} aria-label="Zoom in">＋</button>
          <select className="pdf-control-select" value={fitMode} onChange={(event) => { setFitMode(event.target.value as FitMode); setZoom(1); }} disabled={!pdfDocument} aria-label="Page fit mode">
            <option value="width">Fit width</option>
            <option value="page">Fit page</option>
            <option value="actual">Actual size</option>
          </select>
        </div>

        <div className="pdf-toolbar-group">
          <button type="button" className="pdf-control-button" onClick={() => setRotation((value) => ((value + 90) % 360) as Rotation)} disabled={!pdfDocument} title="Rotate preview 90 degrees">↻</button>
          <button type="button" className={showThumbnails ? "pdf-control-button active" : "pdf-control-button"} onClick={() => setShowThumbnails((value) => !value)} disabled={!pdfDocument} title="Toggle page thumbnails">▦</button>
          <button type="button" className={viewMode === "flow" ? "pdf-control-button active" : "pdf-control-button"} onClick={() => setViewMode((value) => value === "page" ? "flow" : "page")} disabled={!pdfDocument || pdfDocument.numPages > 400} title="Continuous reading mode">☷</button>
          <button type="button" className="pdf-control-button" onClick={toggleFullscreen} title="Fullscreen preview">⛶</button>
          <a className="pdf-control-button pdf-download-control" href={nativeViewerUrl || undefined} download={file.name} aria-label="Download original PDF">↓</a>
        </div>
      </div>

      <div className="pdf-reader-search">
        <form onSubmit={(event) => { event.preventDefault(); void findText(1); }}>
          <span aria-hidden="true">⌕</span>
          <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Find text inside this PDF…" disabled={!pdfDocument || needsPassword} />
          <button type="submit" disabled={!pdfDocument || !searchTerm.trim() || searchBusy}>{searchBusy ? "Searching…" : "Find"}</button>
          <button type="button" className="pdf-search-next" onClick={() => void findText(-1)} disabled={!pdfDocument || !searchTerm.trim() || searchBusy} aria-label="Find previous match">↑</button>
          <button type="button" className="pdf-search-next" onClick={() => void findText(1)} disabled={!pdfDocument || !searchTerm.trim() || searchBusy} aria-label="Find next match">↓</button>
        </form>
        {searchMessage && <p role="status">{searchMessage}</p>}
      </div>

      {loading && <div className="pdf-reader-loading" role="status"><span className="pdf-reader-loader" /><div><strong>Preparing your document</strong><small>Reading the PDF locally and setting up the preview engine.</small></div></div>}

      {needsPassword && <form className="pdf-password-form" onSubmit={submitPassword}>
        <label>PDF password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" placeholder="Enter the current password" /></label>
        <button type="submit" disabled={!password.trim()}>Open PDF</button>
        <p>{passwordMessage}</p>
        <small>The password is used only in this browser. Biblora does not upload this file or password.</small>
      </form>}

      {error && <p className="pdf-preview-error" role="alert">{error}</p>}

      {pdfDocument && !needsPassword && <div className={showThumbnails && viewMode === "page" ? "pdf-reader-body with-thumbnails" : "pdf-reader-body"}>
        {showThumbnails && viewMode === "page" && <aside className="pdf-thumbnail-rail" aria-label="Nearby page thumbnails">
          <div className="pdf-thumbnail-heading"><strong>Pages</strong><span>{pageNumber} / {pdfDocument.numPages}</span></div>
          {bookmarkedPages.length > 0 && <div className="pdf-bookmarks"><span>BOOKMARKS</span>{bookmarkedPages.map((page) => <button key={page} type="button" onClick={() => goToPage(String(page))}>Page {page}</button>)}</div>}
          <div className="pdf-thumbnail-list">
            {thumbnailPages.map((page) => <PdfThumbnail key={page} document={pdfDocument} pageNumber={page} active={page === pageNumber} onSelect={setPageNumber} />)}
          </div>
          <div className="pdf-rail-footnote">Showing nearby pages</div>
        </aside>}

        {viewMode === "page" ? <div className="pdf-single-stage" aria-busy={rendering}>
          <div className="pdf-single-paper">
            <canvas ref={canvasRef} aria-label={"PDF page " + pageNumber} />
            {rendering && <span className="pdf-render-chip"><span className="pdf-mini-loader" /> Updating preview</span>}
          </div>
        </div> : <div className="pdf-flow-stack" ref={setFlowRoot}>
          <div className="pdf-flow-notice">Continuous reading · Pages render as they approach the screen to keep memory use controlled.</div>
          {Array.from({ length: pdfDocument.numPages }, (_, index) => index + 1).map((page) => (
            <PdfFlowPage
              key={page}
              document={pdfDocument}
              pageNumber={page}
              rootElement={flowRoot}
              zoom={zoom}
              rotation={rotation}
              onVisible={setPageNumber}
              onError={handleFlowError}
            />
          ))}
        </div>}
      </div>}

      {viewMode === "flow" && pdfDocument && pdfDocument.numPages > 400 && <p className="pdf-reader-limit">Continuous mode is limited to 400 pages at a time. Use the page-by-page reader for longer documents.</p>}

      {useNativeFallback && nativeViewerUrl && !needsPassword && <div className="pdf-native-fallback">
        <div><strong>Open with your device's PDF viewer</strong><p>Some documents use features outside the built-in reader. Try the original file in your browser or a separate PDF app.</p><a href={nativeViewerUrl} target="_blank" rel="noopener noreferrer">Open PDF in a new tab</a></div>
        <iframe src={nativeViewerUrl} title="Device PDF viewer fallback" />
      </div>}

      <div className="pdf-reader-bottomline">
        <button type="button" className={bookmarkedPages.includes(pageNumber) ? "pdf-bookmark-button saved" : "pdf-bookmark-button"} onClick={toggleBookmark} disabled={!pdfDocument}>☆ {bookmarkedPages.includes(pageNumber) ? "Bookmarked" : "Bookmark page"}</button>
        <span>{rotation ? "Preview rotated " + rotation + "°" : "Original orientation"} · {viewMode === "flow" ? "Continuous flow" : fitMode === "width" ? "Page-by-page" : fitMode === "page" ? "Fit page" : "Actual size"}</span>
        <span>{rendering ? "Rendering…" : pdfDocument ? "Local preview · no upload" : "Waiting for a PDF"}</span>
      </div>
    </section>
  );
}
