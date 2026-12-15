"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup" | "recovery";

function getSafeReturnPath() {
  const requested = new URLSearchParams(window.location.search).get("next");
  return requested && requested.startsWith("/") && !requested.startsWith("//") ? requested : "/";
}

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const returnTo = getSafeReturnPath();

    try {
      if (mode === "signin") {
        const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (result.error) throw result.error;
        router.replace(returnTo);
        router.refresh();
      } else if (mode === "signup") {
        const redirectTo = window.location.origin + "/auth/callback?next=" + encodeURIComponent(returnTo);
        const result = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (result.error) throw result.error;
        if (result.data.session) {
          router.replace(returnTo);
          router.refresh();
        } else {
          setMessage("Account request received. Check your email for the verification link.");
        }
      } else {
        const redirectTo = window.location.origin + "/auth/callback?next=" + encodeURIComponent("/account/password");
        const result = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
        if (result.error) throw result.error;
        setMessage("If an account exists for that email, a password-reset link has been sent. Check your inbox.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const recovery = mode === "recovery";
  const title = recovery ? "Reset your password" : mode === "signin" ? "Welcome back" : "Create your free account";

  return <main className="auth-page">
    <section className="auth-card">
      <Link href="/" className="brand">biblora<span>.</span></Link>
      <p className="muted">One World. Endless Books.</p>
      <h1>{title}</h1>
      {recovery && <p className="muted">Enter your account email. We will send you a secure reset link.</p>}
      <form onSubmit={submit}>
        <label htmlFor="account-email">Email</label>
        <input id="account-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
        {!recovery && <>
          <label htmlFor="account-password">Password</label>
          <input id="account-password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" />
        </>}
        <button className="btn primary" disabled={busy}>
          {busy ? "Please wait…" : recovery ? "Send reset link" : mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      {error && <p className="reader-error" role="alert">{error}</p>}
      {message && <p className="reader-status" role="status">{message}</p>}

      {!recovery && mode === "signin" && <p className="auth-secondary-action">
        <button className="text-button" type="button" onClick={() => { setMode("recovery"); setPassword(""); setMessage(""); setError(""); }}>Forgot password?</button>
      </p>}

      <p className="muted">
        {recovery ? "Remembered your password?" : mode === "signin" ? "New to Biblora?" : "Already have an account?"}
        {" "}
        <button className="text-button" type="button" onClick={() => {
          setMode(recovery ? "signin" : mode === "signin" ? "signup" : "signin");
          setPassword("");
          setMessage("");
          setError("");
        }}>
          {recovery ? "Sign in" : mode === "signin" ? "Create account" : "Sign in"}
        </button>
      </p>
      <Link href="/">← Back to Biblora</Link>
    </section>
  </main>;
}
