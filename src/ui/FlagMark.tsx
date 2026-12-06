/** Bandeirinha colorida (substitui as bolinhas). `filled=false` mostra só o contorno. */
export function FlagMark({ color, size = 13, filled = true, title }: { color: string; size?: number; filled?: boolean; title?: string }) {
  return (
    <svg className="flag-mark" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}>
      {title && <title>{title}</title>}
      <path d="M5 4h12l-2.5 4.5L17 13H5z" fill={filled ? color : 'none'} />
      <path d="M5 21V3" />
    </svg>
  )
}
