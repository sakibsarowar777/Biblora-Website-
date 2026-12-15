"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type VaultItem = {
  id: string;
  name: string;
  size: number;
  createdAt: number;
  salt: string;
  iv: string;
  encrypted: Blob;
};

const DB_NAME = "biblora-offline-vault";
const STORE = "pdfs";

function openVault(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
  });
}

async function saveItem(item: VaultItem) {
  const db = await openVault();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save PDF."));
  });
  db.close();
}

async function getItems(): Promise<VaultItem[]> {
  const db = await openVault();
  const items = await new Promise<VaultItem[]>((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as VaultItem[]);
    request.onerror = () => reject(request.error ?? new Error("Could not read the vault."));
  });
  db.close();
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

async function deleteItem(id: string) {
  const db = await openVault();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not delete PDF."));
  });
  db.close();
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function deriveKey(password: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export default function OfflineVaultPage() {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [password, setPassword] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [activeUrl, setActiveUrl] = useState("");
  const [activeName, setActiveName] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState("100%");
  const [fit, setFit] = useState("width");

  const refresh = async () => setItems(await getItems());
  useEffect(() => { refresh().catch((e) => setError(e instanceof Error ? e.message : "Storage unavailable.")); }, []);
  useEffect(() => () => { if (activeUrl) URL.revokeObjectURL(activeUrl); }, [activeUrl]);

  const totalSize = useMemo(() => items.reduce((sum, item) => sum + item.size, 0), [items]);

  async function lockAndSave() {
    if (!file) return;
    if (password.length < 8) { setError("নিরাপত্তার জন্য কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।"); return; }
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { setError("শুধু PDF ফাইল যোগ করা যাবে।"); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const key = await deriveKey(password, salt);
      const plain = await file.arrayBuffer();
      const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
      const item: VaultItem = {
        id: crypto.randomUUID(), name: file.name, size: file.size, createdAt: Date.now(),
        salt: toBase64(salt), iv: toBase64(iv), encrypted: new Blob([cipher], { type: "application/octet-stream" }),
      };
      await saveItem(item);
      setFile(null); setPassword(""); await refresh();
      setNotice("PDF ফোনের এই ব্রাউজারের ব্যক্তিগত Vault-এ এনক্রিপ্ট করে রাখা হয়েছে।");
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF সেভ করা যায়নি।");
    } finally { setBusy(false); }
  }

  async function unlock(item: VaultItem) {
    if (!password) { setError("Vault খোলার পাসওয়ার্ড দিন।"); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const key = await deriveKey(password, fromBase64(item.salt));
      const cipher = await item.encrypted.arrayBuffer();
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(item.iv) }, key, cipher);
      const url = URL.createObjectURL(new Blob([plain], { type: "application/pdf" }));
      setActiveUrl((old) => { if (old) URL.revokeObjectURL(old); return url; });
      setActiveName(item.name); setPassword("");
      setNotice("PDF আনলক হয়েছে। এই ডিভাইসে দেখা যাবে।");
    } catch {
      setError("পাসওয়ার্ড সঠিক নয় অথবা ফাইলটি ক্ষতিগ্রস্ত।");
    } finally { setBusy(false); }
  }

  function downloadUnlocked() {
    if (!activeUrl) return;
    const link = document.createElement("a");
    link.href = activeUrl; link.download = activeName; link.click();
  }

  async function removeItem(item: VaultItem) {
    if (!window.confirm("এই এনক্রিপ্ট করা PDF Vault থেকে মুছে ফেলবেন?")) return;
    await deleteItem(item.id); await refresh();
    if (activeName === item.name) { setActiveUrl(""); setActiveName(""); }
    setNotice("Vault থেকে PDF মুছে ফেলা হয়েছে।");
  }

  return <main className="shell reader-shell">
    <header className="reader-header">
      <div><Link href="/" className="muted">← Biblora Library</Link><h1 className="reader-title">Offline Library & Security Vault</h1><p className="muted">নিজের PDF ফোনে সেভ, এনক্রিপ্ট, আনলক ও অফলাইনে পড়ুন।</p></div>
    </header>
    <section className="reader-panel">
      <h2>১. PDF নিরাপদে সেভ করুন</h2>
      <p className="reader-status">PDF ফাইলটি আপনার ডিভাইসের ব্রাউজার স্টোরেজে AES-256-GCM দিয়ে এনক্রিপ্ট হবে। পাসওয়ার্ড ছাড়া ফাইলের কনটেন্ট পড়া যাবে না।</p>
      <label className="reader-controls"><span>PDF ফাইল নির্বাচন</span><input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
      {file && <p className="reader-status">{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</p>}
      <label className="reader-controls"><span>Vault পাসওয়ার্ড</span><input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="কমপক্ষে ৮ অক্ষর" /></label>
      <button className="btn primary" disabled={!file || busy} onClick={lockAndSave}>{busy ? "অপেক্ষা করুন…" : "Lock & Save PDF"}</button>
    </section>
    <section className="reader-panel">
      <h2>২. আমার Offline Vault</h2>
      <p className="reader-status">{items.length}টি PDF · মোট {(totalSize / 1024 / 1024).toFixed(2)} MB · এই ডিভাইসের ব্রাউজারে সংরক্ষিত</p>
      {items.length === 0 ? <p className="muted">এখনো কোনো PDF সেভ করা হয়নি।</p> : <div className="reader-pages">
        {items.map((item) => <article className="reader-page" key={item.id}>
          <strong>{item.name}</strong><p className="reader-status">{(item.size / 1024 / 1024).toFixed(2)} MB · {new Date(item.createdAt).toLocaleString()}</p>
          <div className="reader-controls">
            <button className="btn primary" disabled={busy} onClick={() => unlock(item)}>Unlock & Read</button>
            <button className="btn" onClick={() => removeItem(item)}>Delete</button>
          </div>
        </article>)}
      </div>}
      <p className="reader-status">গুরুত্বপূর্ণ: পাসওয়ার্ড ভুলে গেলে Biblora সেটি উদ্ধার করতে পারবে না। ব্রাউজারের ডেটা মুছে গেলে Vault-ও হারাতে পারে। আলাদা ব্যাকআপ রাখুন।</p>
    </section>
    {activeUrl && <section className="reader-panel">
      <div className="reader-header"><div><h2>{activeName}</h2><p className="reader-status">Unlocked · local device only</p></div><button className="btn" onClick={downloadUnlocked}>Download unlocked PDF</button></div>
      <div className="reader-controls">
        <label>Zoom <select value={zoom} onChange={(e) => setZoom(e.target.value)}><option>75%</option><option>90%</option><option>100%</option><option>125%</option><option>150%</option></select></label>
        <label>View <select value={fit} onChange={(e) => setFit(e.target.value)}><option value="width">Fit width</option><option value="page">Fit page</option></select></label>
        <button className="btn" onClick={() => { setActiveUrl(""); setActiveName(""); }}>Lock viewer</button>
      </div>
      <div style={{ overflow: "auto", background: "#fff", borderRadius: 12, height: "75vh" }}>
        <iframe title={activeName} src={activeUrl} style={{ width: zoom === "100%" ? "100%" : zoom, height: fit === "page" ? "75vh" : "75vh", border: 0, minWidth: zoom }} />
      </div>
    </section>}
    {notice && <p className="reader-status" role="status">{notice}</p>}
    {error && <p className="reader-error" role="alert">{error}</p>}
    <section className="reader-panel">
      <h2>৩. Offline AI Translation</h2>
      <p className="reader-status">এই ওয়েব সংস্করণে PDF Vault ও অফলাইন ফাইল রাখা চালু হচ্ছে। ১.৭ GB AI মডেল সরাসরি Android ফোনে চালাতে Native Android অ্যাপ ও ডিভাইস-উপযোগী inference runtime দরকার। এই অ্যাপে এখনো মডেল ইনস্টল বা অনুবাদ চালু হয়নি; সেটি পরের Android build-এর কাজ।</p>
    </section>
  </main>;
}
