/** Estrellas de calificación (solo lectura). El texto accesible dice la calificación exacta. */
export default function Stars({ value, size = 16, className = "" }: { value: number; size?: number; className?: string }) {
  const label = `${value.toLocaleString("es-MX", { maximumFractionDigits: 1 })} de 5 estrellas`;
  return (
    <span role="img" aria-label={label} className={`inline-flex items-center gap-0.5 ${className}`}>
      {[1, 2, 3, 4, 5].map((index) => {
        const fill = Math.max(0, Math.min(1, value - index + 1));
        return (
          <svg key={index} aria-hidden="true" viewBox="0 0 20 20" width={size} height={size}>
            <defs><linearGradient id={`star-${index}-${Math.round(fill * 100)}`}><stop offset={`${fill * 100}%`} stopColor="var(--color-gold)" /><stop offset={`${fill * 100}%`} stopColor="var(--color-sand)" /></linearGradient></defs>
            <path fill={`url(#star-${index}-${Math.round(fill * 100)})`} d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8L10 1.6z" />
          </svg>
        );
      })}
    </span>
  );
}
