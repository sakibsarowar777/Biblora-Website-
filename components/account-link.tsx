"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type AccountLinkProps = { signedInLabel: string; signedOutLabel: string };

export function AccountLink({ signedInLabel, signedOutLabel }: AccountLinkProps) {
  const supabase = useMemo(() => createClient(), []);
  const [signedIn, setSignedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    async function syncAccount(userId: string | null) {
      setSignedIn(Boolean(userId));
      setIsAdmin(false);
      if (!userId) return;
      const { data } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle();
      if (active) setIsAdmin(data?.role === "admin");
    }

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void syncAccount(session?.user.id ?? null);
    });
    void supabase.auth.getUser().then(({ data }) => {
      void syncAccount(data.user?.id ?? null);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  return <>
    {signedIn && isAdmin && <Link className="btn admin-nav-link" href="/admin">Admin</Link>}
    <Link className="btn primary" href={signedIn ? "/library" : "/login"}>
      {signedIn ? signedInLabel : signedOutLabel}
    </Link>
  </>;
}
