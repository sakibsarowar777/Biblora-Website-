"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { languageOptions, type LanguageCode } from "@/lib/i18n/languages";
import { useLanguage } from "@/components/language-provider";

export default function AccountSettingsPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const { language, setLanguage } = useLanguage();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(language);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        router.replace("/login?next=%2Faccount");
        return;
      }
      const { data, error: profileError } = await supabase.from("profiles")
        .select("id,display_name,preferred_language")
        .eq("id", authData.user.id)
        .maybeSingle();
      if (!active) return;
      setEmail(authData.user.email ?? "");
      if (!profileError && data) {
        setProfileId(data.id);
        setDisplayName(data.display_name ?? "");
        const storedLanguage = languageOptions.some((item) => item.code === data.preferred_language)
          ? data.preferred_language as LanguageCode
          : language;
        setPreferredLanguage(storedLanguage);
      } else {
        setError(profileError?.message ?? "Your profile has not been created yet. Please sign out and sign in again.");
      }
      setLoading(false);
    })().catch(() => {
      if (!active) return;
      setError("Could not load your account settings. Please retry.");
      setLoading(false);
    });
    return () => { active = false; };
  }, [language, router, supabase]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profileId || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user || authData.user.id !== profileId) {
        throw new Error("Your account session has changed. Sign in again.");
      }
      const { data, error: updateError } = await supabase.from("profiles")
        .update({
          display_name: displayName.trim() || null,
          preferred_language: preferredLanguage,
          updated_at: new Date().toISOString(),
        })
        .eq("id", profileId)
        .select("id")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!data) throw new Error("Your profile was not updated. Check your session and try again.");
      setLanguage(preferredLanguage);
      setMessage("Your account settings have been saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save your account settings.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <main className="shell personal-library-shell"><p className="muted">Loading account settings…</p></main>;

  return <main className="shell account-settings-shell">
    <Link href="/library" className="muted">← My library</Link>
    <section className="auth-card account-settings-card">
      <h1>Account settings</h1>
      <p className="muted">Manage your public reading name and preferred interface language.</p>
      <p className="account-email"><span className="muted">Email</span><strong>{email || "—"}</strong></p>
      <form onSubmit={save}>
        <label htmlFor="display-name">Display name</label>
        <input id="display-name" type="text" maxLength={80} autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="How your name appears" />
        <label htmlFor="preferred-language">Preferred language</label>
        <select id="preferred-language" value={preferredLanguage} onChange={(event) => setPreferredLanguage(event.target.value as LanguageCode)}>
          {languageOptions.map((item) => <option key={item.code} value={item.code}>{item.nativeName}</option>)}
        </select>
        <button className="btn primary" disabled={busy || !profileId}>{busy ? "Saving…" : "Save settings"}</button>
      </form>
      {error && <p className="reader-error" role="alert">{error}</p>}
      {message && <p className="reader-status" role="status">{message}</p>}
      <Link href="/account/password">Change password</Link>
    </section>
  </main>;
}
