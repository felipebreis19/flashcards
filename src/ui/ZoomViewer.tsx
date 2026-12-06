import { useCallback, useRef, useState, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent, type WheelEvent as RWheelEvent } from 'react'
import './study.css'
import './zoom.css'
import { useBack } from './back'

const MIN = 1, MAX = 8
const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v))

interface View { s: number; x: number; y: number }

/**
 * Imagem em tela cheia com zoom: pinça com dois dedos, toque duplo, roda do mouse ou botões.
 * Recebe o HTML da figura inteira (imagem + retângulos da oclusão), então o que está
 * escondido continua escondido, só que maior.
 */
export function ZoomViewer({ html, onClose }: { html: string; onClose: () => void }) {
  useBack(true, onClose)
  const [v, setV] = useState<View>({ s: 1, x: 0, y: 0 })
  const stage = useRef<HTMLDivElement>(null)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d0: number; m0: { x: number; y: number }; v0: View } | null>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const moved = useRef(0)
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null)

  /** ponto da tela relativo ao centro do palco */
  const rel = (x: number, y: number) => {
    const r = stage.current!.getBoundingClientRect()
    return { x: x - (r.left + r.width / 2), y: y - (r.top + r.height / 2) }
  }
  /** muda a escala mantendo parado o ponto d (relativo ao centro) */
  const zoomAt = useCallback((from: View, s: number, d: { x: number; y: number }): View => {
    const ns = clamp(s)
    if (ns === 1) return { s: 1, x: 0, y: 0 }
    const k = ns / from.s
    return { s: ns, x: d.x - (d.x - from.x) * k, y: d.y - (d.y - from.y) * k }
  }, [])

  const down = (e: RPointerEvent) => {
    stage.current?.setPointerCapture?.(e.pointerId)
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    moved.current = 0
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()]
      pinch.current = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: rel((a.x + b.x) / 2, (a.y + b.y) / 2), v0: v }
      last.current = null
    } else if (pts.current.size === 1) last.current = { x: e.clientX, y: e.clientY }
  }
  const move = (e: RPointerEvent) => {
    if (!pts.current.has(e.pointerId)) return
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current && pts.current.size >= 2) {
      const [a, b] = [...pts.current.values()]
      const p = pinch.current
      const s = clamp(p.v0.s * Math.hypot(a.x - b.x, a.y - b.y) / p.d0)
      const m = rel((a.x + b.x) / 2, (a.y + b.y) / 2)
      // o ponto que estava sob os dedos acompanha os dedos
      const k = s / p.v0.s
      setV({ s, x: m.x - (p.m0.x - p.v0.x) * k, y: m.y - (p.m0.y - p.v0.y) * k })
      moved.current = 99
      return
    }
    if (last.current) {
      const dx = e.clientX - last.current.x, dy = e.clientY - last.current.y
      moved.current += Math.abs(dx) + Math.abs(dy)
      last.current = { x: e.clientX, y: e.clientY }
      setV((o) => (o.s > 1 ? { ...o, x: o.x + dx, y: o.y + dy } : o))
    }
  }
  const up = (e: RPointerEvent) => {
    pts.current.delete(e.pointerId)
    if (pts.current.size < 2 && pinch.current) {
      pinch.current = null
      const rest = [...pts.current.values()][0]
      last.current = rest ? { ...rest } : null
      setV((o) => (o.s <= 1.02 ? { s: 1, x: 0, y: 0 } : o))
      return
    }
    if (pts.current.size === 0 && moved.current < 8 && e.type === 'pointerup') {
      // toque duplo: aproxima no ponto tocado; se já estiver perto, volta ao normal
      const now = Date.now(), t = lastTap.current
      if (t && now - t.t < 320 && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 30) {
        lastTap.current = null
        setV((o) => (o.s > 1 ? { s: 1, x: 0, y: 0 } : zoomAt(o, 2.5, rel(e.clientX, e.clientY))))
      } else lastTap.current = { t: now, x: e.clientX, y: e.clientY }
    }
    if (pts.current.size === 0) last.current = null
  }
  const wheel = (e: RWheelEvent) => {
    const d = rel(e.clientX, e.clientY)
    setV((o) => zoomAt(o, o.s * Math.exp(-e.deltaY / 300), d))
  }
  const dbl = (e: RMouseEvent) => {
    // mouse: o toque duplo acima já cobre; aqui só evita a seleção de texto
    e.preventDefault()
  }
  const step = (f: number) => setV((o) => zoomAt(o, o.s * f, { x: 0, y: 0 }))

  return (
    <div className="zv" role="dialog" aria-label="Imagem ampliada">
      <div className="zv-bar">
        <button onClick={() => step(1 / 1.5)} aria-label="Afastar" disabled={v.s <= 1}>−</button>
        <button className="zv-pct" onClick={() => setV({ s: 1, x: 0, y: 0 })} aria-label="Tamanho normal">{Math.round(v.s * 100)}%</button>
        <button onClick={() => step(1.5)} aria-label="Aproximar" disabled={v.s >= MAX}>＋</button>
        <span className="zv-hint">pinça ou toque duplo</span>
        <button className="zv-close" onClick={onClose} aria-label="Fechar">×</button>
      </div>
      <div className="zv-stage" ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onWheel={wheel} onDoubleClick={dbl}>
        <div className="zv-content card-body" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.s})` }}
          dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  )
}

/**
 * Se o toque foi numa imagem, devolve o HTML do que ampliar: a figura da oclusão inteira
 * (com os retângulos, ou sem eles se noMasks) ou só a imagem.
 */
export function zoomHtmlFrom(target: EventTarget | null, noMasks = false): string | null {
  const el = target instanceof Element ? target : null
  if (!el) return null
  const fig = el.closest('.fc-io')
  if (fig) {
    if (!noMasks) return fig.outerHTML
    const copy = fig.cloneNode(true) as Element
    copy.querySelectorAll('.fc-io-mask').forEach((m) => m.remove())
    return copy.outerHTML
  }
  if (el instanceof HTMLImageElement) return el.outerHTML
  return null
}
