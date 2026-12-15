"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function PasswordUpdatePage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [email, setEmail] = useState("");
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data, error: authError }) => {
      if (!active) return;
      if (!authError && data.user) setEmail(data.user.email ?? "");
      setChecking(false);
    });
    return () => { active = false; };
  }, [supabase]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password.length < 8) {
      setError("Use at least 8 characters for your new password.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error("Your password-reset session is missing or expired. Request a new reset email.");
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setPassword("");
      setConfirmPassword("");
      setMessage("Your password has been updated successfully.");
      window.setTimeout(() => {
        router.replace("/library");
        router.refresh();
      }, 700);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update your password.");
    } finally {
      setBusy(false);
    }
  }

  if (checking) return <main className="auth-page"><section className="auth-card"><p className="muted">Checking your secure session…</p></section></main>;

  return <main className="auth-page">
    <section className="auth-card">
      <Link href="/" className="brand">biblora<span>.</span></Link>
      <p className="muted">One World. Endless Books.</p>
      <h1>Set a new password</h1>
      {email ? <p className="muted">Account: {email}</p> : <p className="reader-error" role="alert">No active password-reset session was found. Open the latest reset link from your email.</p>}
      <form onSubmit={submit}>
        <label htmlFor="new-password">New password</label>
        <input id="new-password" type="password" minLength={8} autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" />
        <label htmlFor="confirm-password">Confirm new password</label>
        <input id="confirm-password" type="password" minLength={8} autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Enter it again" />
        <button className="btn primary" disabled={busy || !email}>{busy ? "Updating…" : "Update password"}</button>
      </form>
      {error && <p className="reader-error" role="alert">{error}</p>}
      {message && <p className="reader-status" role="status">{message}</p>}
      <p><Link href="/login">Back to sign in</Link></p>
    </section>
  </main>;
}
