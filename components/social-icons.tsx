import type { SocialLink } from "@/lib/store-info";

/** Íconos simplificados de cada red (lucide ya no incluye logotipos de marcas). */
const ICONS: Record<SocialLink["key"], React.ReactNode> = {
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  facebook: <path d="M14.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4a21 21 0 0 0-2.4-.1c-2.4 0-4 1.4-4 4.1v2.1H8.6v3h2.7V21" />,
  tiktok: <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.4 2.6 2.1 4.3 5 4.6" />,
};

/** Botones redondos con el ícono de cada red; abren en otra pestaña. `tone` según el fondo (claro u oscuro). */
export default function SocialButtons({ links, tone = "light", className = "" }: { links: SocialLink[]; tone?: "light" | "dark"; className?: string }) {
  if (!links.length) return null;
  const style = tone === "dark"
    ? "border-white/25 text-on-ink hover:border-sand hover:bg-white/10"
    : "border-line-strong/60 bg-surface text-ink hover:border-ink hover:bg-paper-2";
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {links.map((link) => (
        <li key={link.key}>
          <a href={link.url} target="_blank" rel="noopener noreferrer" aria-label={`El Diván en ${link.label} (se abre en otra pestaña)`}
            className={`grid size-11 place-items-center rounded-full border transition-colors ${style}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ICONS[link.key]}</svg>
          </a>
        </li>
      ))}
    </ul>
  );
}
