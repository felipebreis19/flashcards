/** Estrela fina dos cards importantes (bandeira vermelha). */
export function StarMark({ size = 13, decorative = false, filled = false }: { size?: number; decorative?: boolean; filled?: boolean }) {
  return (
    <svg className="star-mark" {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'Importante' })} width={size} height={size} viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7z" />
    </svg>
  )
}
