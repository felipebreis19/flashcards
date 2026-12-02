import { useState } from 'react'

/** Barras verticais de série única (cor do acento), em blocos HTML: cantos de 4 px sem distorção e no máximo 24 px de largura. */
export function Bars({ values, labels, height = 120, ariaLabel }: { values: number[]; labels: string[]; height?: number; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...values)
  return (
    <div className="chart">
      <div className="bars" role="img" aria-label={ariaLabel} style={{ height }} onMouseLeave={() => setHover(null)}>
        {values.map((v, i) => (
          <div key={i} className="slot" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(hover === i ? null : i)}>
            <div className={hover === i ? 'bar hot' : 'bar'} style={{ height: `${v > 0 ? Math.max(2, (v / max) * 100) : 0}%` }} />
          </div>
        ))}
      </div>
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
