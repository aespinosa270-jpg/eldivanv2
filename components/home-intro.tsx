"use client";

import { useEffect, useRef, useState } from "react";
import { INTRO_KEY } from "@/lib/intro";

const DURATION = 3600;

/** Bienvenida animada: el diván rojo y el sillón del analista, con una frase de Freud. Se puede saltar. */
export default function HomeIntro() {
  const [phase, setPhase] = useState<"on" | "leaving" | "off">("on");
  const skip = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains("intro-on")) return; // oculta por CSS: nada que hacer
    try { sessionStorage.setItem(INTRO_KEY, "1"); } catch { /* sin almacenamiento: se mostrará otra vez */ }
    skip.current?.focus({ preventScroll: true });
    const timer = window.setTimeout(() => setPhase("leaving"), DURATION);
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setPhase("leaving"); };
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", onKey); };
  }, []);

  useEffect(() => {
    if (phase !== "leaving") return;
    const timer = window.setTimeout(() => {
      const hadFocus = document.activeElement === skip.current;
      document.documentElement.classList.remove("intro-on");
      setPhase("off");
      if (hadFocus) document.getElementById("contenido")?.focus({ preventScroll: true });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === "off") return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Bienvenida a El Diván" className="home-intro" data-leaving={phase === "leaving" || undefined} onClick={() => setPhase("leaving")}>
      <div className="home-intro-stage">
        <svg viewBox="0 0 320 150" className="home-intro-art" aria-hidden="true">
          <g className="intro-rug">
            <rect x="8" y="128" width="304" height="12" rx="2" fill="#d8c9b3" />
            <path d="M8 134h304" stroke="#b08a4a" strokeWidth="1.2" strokeDasharray="6 5" />
          </g>
          <g className="intro-chair" fill="#1d2d4c">
            <path d="M18 64q0-16 16-16h14q16 0 16 16v36H18z" />
            <rect x="12" y="92" width="58" height="22" rx="6" />
            <rect x="18" y="114" width="5" height="14" rx="1.5" />
            <rect x="59" y="114" width="5" height="14" rx="1.5" />
          </g>
          <g className="intro-couch">
            <path d="M96 100q-6-34 10-46 16-10 26 2 6 9 1 24l-6 20z" fill="#7f2416" />
            <path d="M100 98h196q10 0 10 10v12H90v-12q0-10 10-10z" fill="#9e2f1d" />
            <path d="M92 108h212" stroke="#f7f3ec" strokeOpacity=".28" strokeWidth="1.5" />
            <path d="M110 98q2-11 16-10 12 1 16 10z" fill="#f7f3ec" />
            <rect x="100" y="120" width="6" height="8" rx="1.5" fill="#7f2416" />
            <rect x="290" y="120" width="6" height="8" rx="1.5" fill="#7f2416" />
          </g>
        </svg>
        <blockquote className="home-intro-quote">
          <p>«Donde Ello era, Yo debo devenir.»</p>
          <footer>Sigmund Freud, 1933</footer>
        </blockquote>
        <p className="home-intro-brand">El Diván <span>· Mundo Psicoanalítico</span></p>
      </div>
      <button ref={skip} type="button" className="home-intro-skip" onClick={(event) => { event.stopPropagation(); setPhase("leaving"); }}>Saltar intro</button>
    </div>
  );
}
