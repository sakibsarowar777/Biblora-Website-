import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { translationLanguageOptions } from "@/lib/i18n/languages";
import SubmissionForm from "./submission-form";

export const dynamic = "force-dynamic";

export default async function SubmitBookPage() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  const user = authData.user;

  if (authError || !user) {
    redirect("/login?next=%2Fsubmit");
  }

  const [{ data: profile }, { data: categories, error: categoryError }] = await Promise.all([
    supabase.from("profiles").select("id,display_name").eq("id", user.id).maybeSingle(),
    supabase.from("categories").select("id,slug,name").order("sort_order"),
  ]);

  if (!profile) {
    return (
      <main className="shell submission-shell">
        <Link href="/" className="muted">← Back to Biblora</Link>
        <section className="reader-panel">
          <h1>Account profile unavailable</h1>
          <p className="muted">
            Your sign-in succeeded, but Biblora could not load your profile. Please sign out and sign in again.
          </p>
        </section>
      </main>
    );
  }

  return (
    <SubmissionForm
      userId={user.id}
      email={user.email ?? ""}
      displayName={profile.display_name ?? ""}
      categories={categoryError ? [] : (categories ?? [])}
      languages={translationLanguageOptions.map(({ code, label, nativeName }) => ({
        code,
        label,
        nativeName,
      }))}
      categoryLoadError={Boolean(categoryError)}
    />
  );
}
