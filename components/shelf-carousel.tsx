"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Carrusel horizontal para un anaquel: se desliza con el dedo, con la rueda o con las flechas.
 * No avanza solo (un carrusel automático estorba la lectura y la accesibilidad); se llena solo con lo más nuevo.
 */
export default function ShelfCarousel({ label, children }: { label: string; children: ReactNode }) {
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = useCallback(() => {
    const el = track.current; if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    const el = track.current; if (!el) return;
    const frame = requestAnimationFrame(measure);
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure); observer.observe(el);
    return () => { cancelAnimationFrame(frame); el.removeEventListener("scroll", measure); observer.disconnect(); };
  }, [measure]);

  const move = (direction: 1 | -1) => {
    const el = track.current; if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: reduce ? "auto" : "smooth" });
  };

  const arrow = "absolute top-[38%] z-10 hidden size-11 -translate-y-1/2 place-items-center rounded-full border border-line-strong/50 bg-surface/95 text-ink shadow-card backdrop-blur transition-opacity hover:border-ink disabled:pointer-events-none disabled:opacity-0 md:grid";
  return (
    <div role="region" aria-roledescription="carrusel" aria-label={label} className="relative">
      <ul ref={track} className="container-page mt-8 grid snap-x snap-mandatory auto-cols-[56%] grid-flow-col gap-4 overflow-x-auto scroll-smooth pb-4 [scrollbar-width:thin] motion-reduce:scroll-auto sm:auto-cols-[34%] sm:gap-6 lg:auto-cols-[calc((100%-6rem)/5)]">
        {children}
      </ul>
      <button type="button" onClick={() => move(-1)} disabled={edges.start} aria-label={`Anteriores en ${label}`} className={`${arrow} left-2 xl:left-6`}><ChevronLeft size={20} aria-hidden="true" /></button>
      <button type="button" onClick={() => move(1)} disabled={edges.end} aria-label={`Siguientes en ${label}`} className={`${arrow} right-2 xl:right-6`}><ChevronRight size={20} aria-hidden="true" /></button>
    </div>
  );
}
