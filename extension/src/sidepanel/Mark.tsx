// Our own mark (the speech-bubble D with a spark), drawn inline so every skin can recolour it:
// the bubble takes the accent, the spark the second colour. Never a site's logo.
export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 128 128" width={size} height={size} aria-hidden="true" className="mark">
      <path
        fill="var(--red)"
        fillRule="evenodd"
        d="M36 12 H62 A50 50 0 0 1 62 112 H40 L14 124 L22 104 V26 Q22 12 36 12 Z M46 36 V88 H62 A26 26 0 0 0 62 36 Z"
      />
      <path fill="var(--gold)" d="M62 46 L66 58 L78 62 L66 66 L62 78 L58 66 L46 62 L58 58 Z" />
    </svg>
  );
}
