/** Selo dos cards criados pelo Claude: robô futurista em traço fino. */
export function RobotSeal({ size = 20 }: { size?: number }) {
  return (
    <svg className="robot-seal" role="img" aria-label="Card criado pelo Claude" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.5v2.5" />
      <circle cx="12" cy="2.2" r="0.9" fill="currentColor" stroke="none" />
      <rect x="4.5" y="5" width="15" height="11" rx="4" />
      <path d="M7.5 9.5h9a1.2 1.2 0 0 1 0 2.4h-9a1.2 1.2 0 0 1 0-2.4z" />
      <path d="M9.5 10.7h.01M14.5 10.7h.01" strokeWidth="2" />
      <path d="M2.5 9.5v3M21.5 9.5v3" />
      <path d="M8 16l-1 3.5h10L16 16" />
      <path d="M10 19.5V22M14 19.5V22" />
    </svg>
  )
}
