"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, CameraOff } from "lucide-react";

/** Tipos mínimos de la Barcode Detection API (Chrome en Android); TypeScript aún no los incluye. */
type DetectedBarcode = { rawValue: string; format: string };
type BarcodeDetectorInstance = { detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]> };
type BarcodeDetectorClass = { new (options?: { formats: string[] }): BarcodeDetectorInstance; getSupportedFormats?: () => Promise<string[]> };
const detectorClass = () => (typeof window !== "undefined" ? (window as unknown as { BarcodeDetector?: BarcodeDetectorClass }).BarcodeDetector : undefined);

const WANTED_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"];
const SAME_CODE_PAUSE_MS = 2500;

const subscribeNothing = () => () => {};
const canScan = () => Boolean(detectorClass() && navigator.mediaDevices?.getUserMedia);

/** Pitido corto y vibración al leer un código, para escanear sin mirar la pantalla. */
function feedback() {
  try { navigator.vibrate?.(60); } catch { /* sin vibración */ }
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx(); const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.frequency.value = 1320; gain.gain.value = 0.08; osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.08); osc.onended = () => { void ctx.close(); };
  } catch { /* sin audio */ }
}

type CameraState = "apagada" | "iniciando" | "encendida" | "denegada" | "error";

/**
 * Lector con la cámara trasera. Usa el detector de códigos de barras integrado en Chrome para Android
 * (sin librerías). Donde no existe (iPhone, Firefox) se muestra un aviso y queda la captura manual o el lector Bluetooth.
 */
export default function BarcodeScanner({ onCode }: { onCode: (code: string) => void }) {
  const supported = useSyncExternalStore(subscribeNothing, canScan, () => false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const onCodeRef = useRef(onCode);
  const [state, setState] = useState<CameraState>("apagada");

  useEffect(() => { onCodeRef.current = onCode; }, [onCode]);

  const stop = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setState("apagada");
  }, []);

  const start = useCallback(async () => {
    const Detector = detectorClass();
    if (!Detector || !videoRef.current) return;
    setState("iniciando");
    try {
      const available = await Detector.getSupportedFormats?.().catch(() => WANTED_FORMATS) ?? WANTED_FORMATS;
      const formats = WANTED_FORMATS.filter((format) => available.includes(format));
      const detector = new Detector({ formats: formats.length ? formats : WANTED_FORMATS });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      setState("encendida");
      const tick = async () => {
        if (!streamRef.current) return;
        try {
          if (video.readyState >= 2) {
            const [found] = await detector.detect(video);
            const code = found?.rawValue?.trim();
            const now = Date.now();
            if (code && (code !== lastRef.current.code || now - lastRef.current.at > SAME_CODE_PAUSE_MS)) {
              lastRef.current = { code, at: now };
              feedback();
              onCodeRef.current(code);
            } else if (code) lastRef.current.at = now; // el mismo libro sigue frente a la cámara
          }
        } catch { /* un cuadro ilegible no detiene el lector */ }
        timerRef.current = setTimeout(tick, 180);
      };
      void tick();
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setState((error as DOMException)?.name === "NotAllowedError" ? "denegada" : "error");
    }
  }, []);

  // Apaga la cámara al salir de la pantalla o al bloquear el teléfono.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") stop(); };
    document.addEventListener("visibilitychange", onHide);
    return () => { document.removeEventListener("visibilitychange", onHide); stop(); };
  }, [stop]);

  if (!supported) {
    return (
      <p className="rounded-card border border-line bg-surface p-4 text-sm leading-relaxed text-muted">
        Este navegador no puede leer códigos con la cámara. Usa <b className="text-ink">Chrome en Android</b>, un lector Bluetooth (escribe el código en el campo de abajo) o captura el ISBN a mano.
      </p>
    );
  }

  const on = state === "encendida" || state === "iniciando";
  return (
    <div className="grid gap-3">
      <div className={`relative overflow-hidden rounded-card bg-ink-3 ${on ? "aspect-[4/3]" : "hidden"}`}>
        <video ref={videoRef} muted playsInline className="h-full w-full object-cover" aria-label="Vista de la cámara para leer el código de barras" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-[12%] top-1/2 h-24 -translate-y-1/2 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgb(19_32_58/0.35)]" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-[14%] top-1/2 h-0.5 bg-accent/90" />
        {state === "iniciando" && <p className="absolute inset-x-0 bottom-3 text-center text-sm text-on-ink">Abriendo la cámara…</p>}
      </div>
      <button type="button" onClick={on ? stop : start} className={`flex min-h-12 items-center justify-center gap-2 rounded-control px-4 text-base font-semibold transition-colors ${on ? "border border-line-strong/60 bg-surface text-ink" : "bg-ink text-on-ink hover:bg-ink-2"}`}>
        {on ? <><CameraOff size={20} aria-hidden="true" /> Apagar cámara</> : <><Camera size={20} aria-hidden="true" /> Escanear con la cámara</>}
      </button>
      {state === "denegada" && <p role="alert" className="text-sm text-danger">No hay permiso para usar la cámara. Actívalo en Chrome: candado junto a la dirección → Permisos → Cámara.</p>}
      {state === "error" && <p role="alert" className="text-sm text-danger">No se pudo abrir la cámara. Cierra otras apps que la estén usando e intenta de nuevo.</p>}
    </div>
  );
}
