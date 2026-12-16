"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type AccountLinkProps = { signedInLabel: string; signedOutLabel: string };

export function AccountLink({ signedInLabel, signedOutLabel }: AccountLinkProps) {
  const supabase = useMemo(() => createClient(), []);
  const [signedIn, setSignedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserId(session?.user.id ?? null);
    });
    void supabase.auth.getUser().then(({ data }) => {
      if (active) setUserId(data.user?.id ?? null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    let active = true;
    setSignedIn(Boolean(userId));
    setIsAdmin(false);
    if (!userId) return () => { active = false; };
    void supabase.from("profiles").select("role").eq("id", userId).maybeSingle()
      .then(({ data }) => {
        if (active) setIsAdmin(data?.role === "admin");
      });
    return () => { active = false; };
  }, [supabase, userId]);

  return <>
    {signedIn && isAdmin && <Link className="btn admin-nav-link" href="/admin">Admin</Link>}
    <Link className="btn primary" href={signedIn ? "/library" : "/login"}>
      {signedIn ? signedInLabel : signedOutLabel}
    </Link>
  </>;
}
