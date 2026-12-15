"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type AccountLinkProps = { signedInLabel: string; signedOutLabel: string };

export function AccountLink({ signedInLabel, signedOutLabel }: AccountLinkProps) {
  const supabase = useMemo(() => createClient(), []);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session?.user));
    });
    void supabase.auth.getUser().then(({ data }) => {
      if (active) setSignedIn(Boolean(data.user));
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  return <Link className="btn primary" href={signedIn ? "/library" : "/login"}>
    {signedIn ? signedInLabel : signedOutLabel}
  </Link>;
}
