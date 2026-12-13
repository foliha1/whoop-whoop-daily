// Account gate for sign-in-only screens (Daily Archive, 13 Dec 2026).
// `ready` stays false until the stored session has been checked, so a
// signed-in player never flashes the sign-in screen or gets redirected.
// ?asaccount=1 previews the signed-in view on previews / local dev only.
import { useEffect, useState } from "react";
import { getSessionEmail, onAccountChange, whenAccountReady } from "@/lib/account";
import { debugAllowedHost } from "@/lib/previewHost";

const previewSignedIn = (): boolean =>
  typeof window !== "undefined" && debugAllowedHost() && new URLSearchParams(window.location.search).get("asaccount") === "1";

export function useAccountGate(): { ready: boolean; signedIn: boolean } {
  const [email, setEmail] = useState<string | null>(() => getSessionEmail());
  const [ready, setReady] = useState(() => getSessionEmail() !== null);
  useEffect(() => {
    let live = true;
    void whenAccountReady().then((found) => { if (live) { setEmail(found); setReady(true); } });
    const off = onAccountChange((next) => { if (live) { setEmail(next); setReady(true); } });
    return () => { live = false; off(); };
  }, []);
  if (previewSignedIn()) return { ready: true, signedIn: true };
  return { ready, signedIn: email !== null };
}
