"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";

import { COOKIE_CHOICE_KEY as STORAGE_KEY } from "@/lib/cookie-choice";
const OPEN_PREFERENCES_EVENT = "eldivan:open-cookie-preferences";

const choiceListeners = new Set<() => void>();
function readChoice() { try { return localStorage.getItem(STORAGE_KEY) !== null; } catch { return true; } }
function subscribeChoice(listener: () => void) { choiceListeners.add(listener); return () => { choiceListeners.delete(listener); }; }

export default function CookieConsent() {
  const pathname = usePathname();
  // The stored choice is read through an external store (no setState inside an effect); `reopened` handles "change my preferences".
  // On the server (and while hydrating) the banner is rendered but hidden by CSS; the inline script in the layout shows it
  // before the first paint when there is no stored choice. Painting it with the page keeps it from becoming a late LCP.
  const hasChoice = useSyncExternalStore(subscribeChoice, readChoice, () => false);
  const [reopened, setReopened] = useState(false);
  useEffect(() => {
    const reopen = () => setReopened(true);
    window.addEventListener(OPEN_PREFERENCES_EVENT, reopen);
    return () => window.removeEventListener(OPEN_PREFERENCES_EVENT, reopen);
  }, []);
  const visible = reopened || !hasChoice;
  function choose(choice: "necessary" | "optional-rejected") {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ choice, savedAt: new Date().toISOString() })); }
    finally { document.documentElement.classList.remove("cookie-pending"); choiceListeners.forEach((listener) => listener()); setReopened(false); }
  }
  if (!visible || pathname.startsWith("/administracion")) return null;
  return (
    <div className="cookie-gate" data-open={reopened || undefined}>
    <aside aria-labelledby="cookie-consent-title" className="fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-3xl rounded-card border border-line bg-surface/95 p-5 text-text shadow-raised backdrop-blur-md sm:inset-x-6 sm:bottom-6 sm:flex sm:items-center sm:gap-6">
      <div className="grid gap-1.5">
        <h2 id="cookie-consent-title" className="text-xl">Usamos almacenamiento necesario</h2>
        <p className="text-sm text-muted">Las cookies esenciales mantienen tu sesión y el carrito se guarda en este dispositivo. No usamos cookies de analítica ni de publicidad. <Link href="/politica-de-cookies" className="text-accent underline">Política de cookies</Link></p>
      </div>
      <div className="mt-4 grid shrink-0 grid-cols-2 gap-2 sm:mt-0 sm:flex">
        <Button variant="secondary" onClick={() => choose("optional-rejected")}>Rechazar opcionales</Button>
        <Button onClick={() => choose("necessary")}>Aceptar</Button>
      </div>
    </aside>
    </div>
  );
}
