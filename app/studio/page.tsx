"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const languages = [
  ["bn", "বাংলা"], ["en", "English"], ["hi", "हिन्दी"], ["ur", "اردو"],
  ["ar", "العربية"], ["es", "Español"], ["fr", "Français"], ["de", "Deutsch"],
  ["zh", "中文"], ["ja", "日本語"], ["pt", "Português"], ["ru", "Русский"],
];

const tools = [
  { icon: "文", title: "AI PDF Translation", desc: "Translate selectable or scanned PDF pages into your language.", state: "Engine connection pending" },
  { icon: "✎", title: "Edit PDF", desc: "Add text, notes, highlights, signatures and image overlays.", state: "In development" },
  { icon: "＋", title: "Create PDF", desc: "Create a PDF from text, images and documents.", state: "In development" },
  { icon: "▤", title: "Merge & Split", desc: "Combine files or export selected page ranges.", state: "In development" },
  { icon: "◫", title: "Organize pages", desc: "Rotate, reorder, crop or remove pages.", state: "In development" },
  { icon: "⌕", title: "OCR scanner", desc: "Recognize text in scanned pages and image-based PDFs.", state: "AI engine connection pending" },
  { icon: "⇄", title: "Convert files", desc: "Convert PDF to images or text and prepare other formats.", state: "In development" },
  { icon: "⬇", title: "Compress & Export", desc: "Choose output quality and download your result.", state: "In development" },
];

export default function PdfStudioPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [targetLanguage, setTargetLanguage] = useState("bn");
  const [quality, setQuality] = useState("balanced");
  const [layout, setLayout] = useState("preserve");
  const [pageRange, setPageRange] = useState("all");

  useEffect(() => {
    if (!file) { setPreviewUrl(""); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function chooseFile(next: File | null) {
    if (!next) return;
    if (next.type !== "application/pdf" && !next.name.toLowerCase().endsWith(".pdf")) {
      window.alert("Please choose a PDF file.");
      return;
    }
    setFile(next);
  }

  return <main className="studio">
    <header className="studio-top">
      <Link href="/" className="studio-brand">biblora<span>.</span></Link>
      <nav><Link href="/">Library</Link><span>PDF Studio</span><Link href="/offline">Private Vault</Link></nav>
    </header>

    <section className="studio-hero">
      <div className="studio-kicker">YOUR DOCUMENT WORKSPACE</div>
      <h1>PDF Studio</h1>
      <p>Translate, create, edit and organize your own PDF documents in one workspace.</p>
      <div className="studio-privacy">🔒 Your selected file stays in this browser until you choose a feature that needs the AI server. It is not published to the Biblora library.</div>
    </section>

    <section className="studio-upload">
      <div className="upload-symbol">↑</div>
      <h2>{file ? "Your PDF is ready" : "Start with a PDF"}</h2>
      <p>{file ? file.name : "Choose a PDF from your device to open your workspace."}</p>
      <label className="studio-button" htmlFor="studio-file">{file ? "Choose another PDF" : "Choose PDF file"}</label>
      <input id="studio-file" type="file" accept="application/pdf,.pdf" onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
      {file && <div className="file-meta">{(file.size / 1024 / 1024).toFixed(2)} MB · PDF · Local browser preview</div>}
    </section>

    {file && previewUrl && <section className="studio-preview">
      <div className="studio-section-heading"><div><div className="studio-kicker">DOCUMENT PREVIEW</div><h2>{file.name}</h2></div><a className="studio-button secondary" href={previewUrl} download={file.name}>Download original</a></div>
      <iframe title="PDF preview" src={previewUrl} />
    </section>}

    <section className="studio-options">
      <div className="studio-kicker">TRANSLATION SETTINGS</div>
      <h2>Set up your translation</h2>
      <p>Choose the output language and how the translated document should look.</p>
      <div className="settings-grid">
        <label>Translate into<select value={targetLanguage} onChange={(e) => setTargetLanguage(e.target.value)}>{languages.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
        <label>Translation quality<select value={quality} onChange={(e) => setQuality(e.target.value)}><option value="fast">Fast</option><option value="balanced">Balanced</option><option value="high">High quality</option></select></label>
        <label>Document layout<select value={layout} onChange={(e) => setLayout(e.target.value)}><option value="preserve">Preserve original layout</option><option value="bilingual">Original + translation</option><option value="text">Translated text only</option></select></label>
        <label>Pages to process<select value={pageRange} onChange={(e) => setPageRange(e.target.value)}><option value="all">All pages</option><option value="selected">Selected page range (when connected)</option></select></label>
      </div>
      <div className="engine-note"><strong>AI engine status: Not connected yet</strong><span>The 2B model and scanned-page vision service are prepared in the repository. Translation becomes available after the model host is started and securely connected to the website.</span></div>
      <button className="studio-button" disabled={!file} title="Available after the AI engine is connected">Translate PDF · Coming soon</button>
    </section>

    <section className="studio-tools">
      <div className="studio-kicker">ALL YOUR PDF TOOLS</div><h2>One studio. Many possibilities.</h2>
      <p>These tools are being added in stages. The status on each card shows what is not ready yet.</p>
      <div className="tool-grid">{tools.map((tool) => <article className="tool-card" key={tool.title}>
        <div className="tool-icon">{tool.icon}</div><h3>{tool.title}</h3><p>{tool.desc}</p><small>{tool.state}</small>
      </article>)}</div>
    </section>

    <footer className="studio-footer"><Link href="/">← Back to Biblora Library</Link><span>One World. Endless Books.</span></footer>

    <style jsx>{`
      .studio{--teal:#80e7d7;--muted:#a4a8c1;max-width:1160px;width:calc(100% - 40px);margin:auto;color:#f7f5ff;padding-bottom:50px}
      .studio-top{height:76px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #ffffff1b}
      .studio-brand{font-size:24px;font-weight:800;letter-spacing:-1px}.studio-brand span{color:var(--teal)}
      .studio-top nav{display:flex;gap:22px;color:#c1c4d8;font-size:14px}.studio-top nav span{color:var(--teal)}
      .studio-hero{padding:62px 0 28px}.studio-kicker{font-size:11px;letter-spacing:2.5px;color:var(--teal);font-weight:800}
      .studio-hero h1{font:600 clamp(42px,7vw,68px)/1.05 'Playfair Display',serif;margin:14px 0}
      .studio-hero p,.studio-options>p,.studio-tools>p{color:var(--muted);line-height:1.7;max-width:680px}
      .studio-privacy{margin-top:20px;padding:14px 16px;background:#102c32;border:1px solid #80e7d744;border-radius:12px;color:#c8f4ed;font-size:13px;line-height:1.6}
      .studio-upload,.studio-options,.studio-preview{background:#111a31;border:1px solid #ffffff1b;border-radius:20px;padding:26px;margin:22px 0}
      .studio-upload{text-align:center;border-style:dashed;padding:34px 20px}.upload-symbol{width:52px;height:52px;border-radius:16px;background:#80e7d71c;color:var(--teal);display:grid;place-items:center;font-size:28px;margin:0 auto 14px}
      .studio-upload h2,.studio-options h2,.studio-tools h2,.studio-preview h2{font:600 26px 'Playfair Display',serif;margin:8px 0}
      .studio-upload p{color:var(--muted);overflow-wrap:anywhere}#studio-file{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
      .studio-button{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:11px 20px;border-radius:999px;background:var(--teal);color:#081522;font-weight:800;border:0;cursor:pointer;margin-top:10px}
      .studio-button:disabled{opacity:.5;cursor:not-allowed}.studio-button.secondary{background:#ffffff12;color:#fff;border:1px solid #ffffff30;margin:0}
      .file-meta{font-size:12px;color:var(--muted);margin-top:12px}
      .studio-section-heading{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:16px}
      .studio-preview iframe{width:100%;height:70vh;border:0;border-radius:12px;background:#fff}
      .settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:22px 0}
      .settings-grid label{display:grid;gap:8px;font-size:13px;color:#d8d9e6}
      .settings-grid select{width:100%;min-height:46px;padding:10px 12px;border-radius:10px;border:1px solid #ffffff30;background:#090d1f;color:#fff}
      .engine-note{display:grid;gap:6px;background:#302817;border:1px solid #e7bd6640;border-radius:12px;padding:15px;margin:18px 0;color:#f6deb0;font-size:13px;line-height:1.6}
      .engine-note span{color:#d9c9a8}
      .studio-tools{padding:38px 0}.tool-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-top:22px}
      .tool-card{padding:20px;border:1px solid #ffffff1b;background:linear-gradient(145deg,#182541,#10172b);border-radius:16px;min-width:0}
      .tool-icon{width:40px;height:40px;display:grid;place-items:center;border-radius:12px;background:#80e7d71c;color:var(--teal);font-size:20px}
      .tool-card h3{font-size:16px;margin:14px 0 8px}.tool-card p{font-size:13px;line-height:1.6;color:var(--muted);min-height:62px}
      .tool-card small{color:var(--teal);font-size:11px}.studio-footer{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #ffffff1b;padding-top:24px;color:var(--muted);font-size:13px}
      @media(max-width:760px){.studio{width:calc(100% - 28px)}.studio-top{height:auto;min-height:68px;flex-wrap:wrap;gap:12px;padding:14px 0}.studio-top nav{width:100%;justify-content:space-between;gap:8px;font-size:13px}.studio-hero{padding:42px 0 20px}.studio-upload,.studio-options,.studio-preview{padding:18px}.settings-grid{grid-template-columns:1fr}.tool-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.tool-card{padding:15px}.tool-card p{min-height:90px}.studio-preview iframe{height:60vh}}
      @media(max-width:380px){.tool-grid{grid-template-columns:1fr}.tool-card p{min-height:0}.studio-footer{flex-direction:column}}
    `}</style>
  </main>;
}
