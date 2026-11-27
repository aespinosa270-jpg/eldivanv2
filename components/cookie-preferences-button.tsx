"use client";

export default function CookiePreferencesButton({ className }: { className?: string }) {
  return <button type="button" onClick={() => window.dispatchEvent(new Event("eldivan:open-cookie-preferences"))} className={className}>Preferencias de cookies</button>;
}
