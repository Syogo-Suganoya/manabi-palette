export function Compass({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden>
      <circle cx="20" cy="20" r="17.5" stroke="currentColor" strokeWidth="2" />
      <circle cx="20" cy="20" r="1.6" fill="currentColor" />
      <path d="M20 6 L23.5 19 L20 22 L16.5 19 Z" fill="currentColor" />
      <path
        d="M20 34 L16.5 21 L20 18 L23.5 21 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M6 20 L18 18 M34 20 L22 18" stroke="currentColor" strokeWidth="1.2" opacity="0.6" />
    </svg>
  );
}
