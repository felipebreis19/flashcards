import { useState } from 'react'

/** Barras verticais de série única (cor do acento). `labels[i]` aparece na dica. */
export function Bars({ values, labels, height = 120, ariaLabel }: { values: number[]; labels: string[]; height?: number; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...values)
  const w = 100 / values.length
  return (
    <div className="chart">
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" role="img" aria-label={ariaLabel} style={{ height }}>
        <line x1="0" x2="100" y1={height - 0.5} y2={height - 0.5} className="axis" vectorEffect="non-scaling-stroke" />
        {values.map((v, i) => {
          const h = (v / max) * (height - 4)
          const bw = Math.min(w * 0.7, 6)
          const x = i * w + (w - bw) / 2
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onTouchStart={() => setHover(i)}>
              <rect x={i * w} y="0" width={w} height={height} fill="transparent" />
              {v > 0 && <path className={hover === i ? 'bar hot' : 'bar'} d={`M${x},${height} V${height - h + 1.5} Q${x},${height - h} ${x + 1.5},${height - h} H${x + bw - 1.5} Q${x + bw},${height - h} ${x + bw},${height - h + 1.5} V${height} Z`} />}
            </g>
          )
        })}
      </svg>
      <div className="chart-foot"><span>{labels[0]}</span><span className="tip">{hover !== null ? `${labels[hover]}: ${values[hover]}` : ''}</span><span>{labels[labels.length - 1]}</span></div>
    </div>
  )
}

export interface Segment { key: string; label: string; value: number }

/** Barra única dividida em partes (partes do todo), com legenda sempre visível. */
export function SegmentBar({ segments }: { segments: Segment[] }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1
  return (
    <div className="segbar">
      <div className="segbar-track" role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(', ')}>
        {segments.filter((s) => s.value > 0).map((s) => (
          <div key={s.key} className={`seg-${s.key}`} style={{ flexGrow: s.value }} title={`${s.label}: ${s.value} (${Math.round((s.value / total) * 100)}%)`} />
        ))}
      </div>
      <ul className="legend">
        {segments.map((s) => <li key={s.key}><span className={`dot seg-${s.key}`} />{s.label} {Math.round((s.value / total) * 100)}%</li>)}
      </ul>
    </div>
  )
}

/** Mapa de dias estudados: colunas = semanas, linhas = dias. Intensidade em um tom só. */
export function Heatmap({ values, labels }: { values: number[]; labels: string[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...values)
  const level = (v: number) => (v === 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)))
  return (
    <div className="chart">
      <div className="heat" role="img" aria-label="Dias estudados nas últimas 12 semanas">
        {values.map((v, i) => (
          <div key={i} className={`cell l${level(v)}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onTouchStart={() => setHover(i)} />
        ))}
      </div>
      <div className="chart-foot"><span>{labels[0]}</span><span className="tip">{hover !== null ? `${labels[hover]}: ${values[hover]} revisões` : ''}</span><span>hoje</span></div>
    </div>
  )
}
