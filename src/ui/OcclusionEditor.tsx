import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import './occlusion.css'
import { parseOcclusionShapes, serializeOcclusionShapes, type OccShape } from '../core/occlusionEdit'
import { resolveMedia } from '../data/media'
import { storePastedImage } from '../data/browse'

type Drag =
  | { kind: 'draw'; x0: number; y0: number; x: number; y: number }
  | { kind: 'move'; idx: number; x0: number; y0: number; orig: OccShape }
  | { kind: 'resize'; idx: number; x0: number; y0: number; orig: OccShape }

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const MIN = 0.015
const ZMAX = 5
const zclamp = (z: number) => Math.min(ZMAX, Math.max(1, z))

/**
 * Editor visual da oclusão: arraste para desenhar; toque num retângulo para escolher,
 * arraste para mover, puxe o canto para mudar o tamanho. Mesmo número = aparecem juntos.
 * Zoom: pinça com dois dedos (também move a imagem) ou os botões − / ＋. Os retângulos
 * guardam posição em porcentagem, então o zoom não muda o que está escondido.
 */
export function OcclusionEditor({ occlusion, image, onChange }: {
  occlusion: string; image: string
  onChange: (occlusion: string, image: string) => void
}) {
  const [shapes, setShapes] = useState<OccShape[]>(() => parseOcclusionShapes(occlusion))
  const [img, setImg] = useState(image)
  const [src, setSrc] = useState('')
  const [sel, setSel] = useState<number | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const vp = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  /** modo só ver: um dedo move a imagem, dois dedos dão zoom; não desenha nem mexe nos retângulos */
  const [viewOnly, setViewOnly] = useState(false)
  const pan = useRef<{ x: number; y: number } | null>(null)
  const [baseW, setBaseW] = useState(0)
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d0: number; z0: number; cx: number; cy: number } | null>(null)
  const pendingScroll = useRef<{ left: number; top: number } | null>(null)

  // largura da imagem em 100%: cabe na tela sem passar do tamanho original
  const measure = () => {
    const el = vp.current, im = el?.querySelector('img')
    if (!el || !im || !im.naturalWidth) return
    setBaseW(Math.min(im.naturalWidth, el.clientWidth))
  }
  useEffect(() => {
    const el = vp.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [src])
  useLayoutEffect(() => {
    const el = vp.current, p = pendingScroll.current
    if (!el || !p) return
    el.scrollLeft = p.left; el.scrollTop = p.top
    pendingScroll.current = null
  }, [zoom])
  /** muda o zoom mantendo parado o ponto (x, y) da tela */
  const zoomAt = (z: number, x?: number, y?: number) => {
    const el = vp.current
    const nz = zclamp(z)
    if (!el) { setZoom(nz); return }
    const r = el.getBoundingClientRect()
    const mx = (x ?? r.left + r.width / 2) - r.left, my = (y ?? r.top + r.height / 2) - r.top
    const k = nz / zoom
    pendingScroll.current = { left: (el.scrollLeft + mx) * k - mx, top: (el.scrollTop + my) * k - my }
    setZoom(nz)
  }

  useEffect(() => {
    let alive = true
    resolveMedia(img).then((h) => { if (alive) setSrc(/<img\b[^>]*\bsrc=["']([^"']+)["']/i.exec(h)?.[1] ?? '') })
    return () => { alive = false }
  }, [img])

  const commit = (next: OccShape[], nextImg = img) => { setShapes(next); onChange(serializeOcclusionShapes(next), nextImg) }
  const hideAll = shapes.length ? shapes.every((s) => s.hideAll) : true

  const pos = (e: RPointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) }
  }
  const startPinch = () => {
    const el = vp.current
    const [a, b] = [...pts.current.values()]
    if (!el || !a || !b) return
    const r = el.getBoundingClientRect()
    const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top
    // ponto da imagem (em tamanho 1×) que está entre os dedos
    pinch.current = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: zoom, cx: (el.scrollLeft + mx) / zoom, cy: (el.scrollTop + my) / zoom }
  }
  const down = (e: RPointerEvent, target: { idx: number; handle?: boolean } | null) => {
    if (!box.current || !src) return
    e.preventDefault(); e.stopPropagation()
    box.current.setPointerCapture(e.pointerId)
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pts.current.size >= 2) {
      pan.current = null
      // segundo dedo: cancela o desenho/arrasto e vira zoom
      if (drag && drag.kind !== 'draw') setShapes((cur) => { const n = [...cur]; n[drag.idx] = drag.orig; return n })
      setDrag(null)
      startPinch()
      return
    }
    if (pinch.current) return
    if (viewOnly) { pan.current = { x: e.clientX, y: e.clientY }; return }
    const p = pos(e)
    if (!target) { setSel(null); setDrag({ kind: 'draw', x0: p.x, y0: p.y, x: p.x, y: p.y }); return }
    setSel(target.idx)
    setDrag({ kind: target.handle ? 'resize' : 'move', idx: target.idx, x0: p.x, y0: p.y, orig: shapes[target.idx] })
  }
  const move = (e: RPointerEvent) => {
    if (pts.current.has(e.pointerId)) pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current) {
      const el = vp.current
      const [a, b] = [...pts.current.values()]
      if (!el || !a || !b) return
      const p = pinch.current
      const nz = zclamp(p.z0 * Math.hypot(a.x - b.x, a.y - b.y) / p.d0)
      const r = el.getBoundingClientRect()
      const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top
      // o ponto que estava entre os dedos acompanha os dedos (zoom + mover juntos)
      pendingScroll.current = { left: p.cx * nz - mx, top: p.cy * nz - my }
      if (nz === zoom) { el.scrollLeft = pendingScroll.current.left; el.scrollTop = pendingScroll.current.top; pendingScroll.current = null }
      else setZoom(nz)
      return
    }
    if (pan.current) {
      const el = vp.current
      if (el) { el.scrollLeft -= e.clientX - pan.current.x; el.scrollTop -= e.clientY - pan.current.y }
      pan.current = { x: e.clientX, y: e.clientY }
      return
    }
    if (!drag) return
    const p = pos(e)
    if (drag.kind === 'draw') { setDrag({ ...drag, x: p.x, y: p.y }); return }
    const o = drag.orig, dx = p.x - drag.x0, dy = p.y - drag.y0
    const next = [...shapes]
    next[drag.idx] = drag.kind === 'move'
      ? { ...o, raw: undefined, left: clamp(o.left + dx, 0, 1 - o.width), top: clamp(o.top + dy, 0, 1 - o.height) }
      : { ...o, raw: undefined, width: clamp(o.width + dx, MIN, 1 - o.left), height: clamp(o.height + dy, MIN, 1 - o.top) }
    setShapes(next)
  }
  const up = (e: RPointerEvent) => {
    pts.current.delete(e.pointerId)
    if (pts.current.size === 0) pan.current = null
    if (pinch.current) {
      // só volta a desenhar depois de tirar todos os dedos
      if (pts.current.size === 0) pinch.current = null
      return
    }
    if (!drag) return
    if (drag.kind === 'draw') {
      const left = Math.min(drag.x0, drag.x), top = Math.min(drag.y0, drag.y)
      const width = Math.abs(drag.x - drag.x0), height = Math.abs(drag.y - drag.y0)
      if (width > MIN && height > MIN) {
        const group = Math.max(0, ...shapes.map((s) => s.group)) + 1
        commit([...shapes, { group, left, top, width, height, hideAll }])
        setSel(shapes.length)
      }
    } else {
      commit(shapes)
    }
    setDrag(null)
  }

  const selShape = sel !== null ? shapes[sel] : undefined
  const setGroup = (g: number) => {
    if (sel === null) return
    const next = [...shapes]
    next[sel] = { ...next[sel], group: Math.max(1, g), raw: undefined }
    commit(next)
  }
  const remove = () => {
    if (sel === null) return
    commit(shapes.filter((_, i) => i !== sel))
    setSel(null)
  }
  const setMode = (all: boolean) => commit(shapes.map((s) => ({ ...s, hideAll: all, raw: undefined })))

  const pickImage = async (file: File | undefined) => {
    if (!file) return
    const { name } = await storePastedImage(file)
    const html = `<img src="${name}">`
    setImg(html)
    commit(shapes, html)
  }

  const pct = (v: number) => `${v * 100}%`
  const draft = drag?.kind === 'draw' ? drag : null
  return (
    <div className="occ-editor">
      <div className="field-label">Imagem e áreas escondidas</div>
      {!src
        ? (
          <div className="occ-empty">
            <p>Escolha a imagem do card. Depois é só arrastar o dedo sobre o que quer esconder.</p>
            <button type="button" className="primary-btn" onClick={() => fileRef.current?.click()}>Escolher imagem</button>
          </div>
        )
        : (
          <>
            <div className="occ-tools" role="toolbar" aria-label="Oclusão">
              {selShape
                ? <>
                    <span className="occ-num" role="group" aria-label="Número do retângulo">
                      <button type="button" onClick={() => setGroup(selShape.group - 1)} aria-label="Diminuir número">−</button>
                      <b aria-live="polite">{selShape.group}</b>
                      <button type="button" onClick={() => setGroup(selShape.group + 1)} aria-label="Aumentar número">＋</button>
                    </span>
                    <button type="button" className="pill-btn danger-pill" onClick={remove}>Apagar retângulo</button>
                  </>
                : <span className="hint">{viewOnly ? 'Modo só ver: nada é alterado. Toque em "Só ver" de novo para voltar a editar.' : 'Arraste sobre a imagem para esconder uma área. Toque num retângulo para editar.'}</span>}
            </div>
            <div className="occ-zoom" role="group" aria-label="Zoom da imagem">
              <button type="button" onClick={() => zoomAt(zoom / 1.5)} disabled={zoom <= 1} aria-label="Afastar">−</button>
              <button type="button" className="occ-zoom-pct" onClick={() => zoomAt(1)} aria-label="Tamanho normal">{Math.round(zoom * 100)}%</button>
              <button type="button" onClick={() => zoomAt(zoom * 1.5)} disabled={zoom >= ZMAX} aria-label="Aproximar">＋</button>
              <button type="button" className={'occ-view' + (viewOnly ? ' on' : '')} aria-pressed={viewOnly}
                onClick={() => { setViewOnly((v) => !v); setSel(null) }}>{viewOnly ? '✋ Só ver (ligado)' : '✋ Só ver'}</button>
              <span className="mute">{viewOnly ? 'um dedo move, dois dedos dão zoom' : 'dois dedos: aproximar e mover'}</span>
            </div>
            <div className={'occ-viewport' + (zoom > 1 ? ' zoomed' : '') + (viewOnly ? ' view-only' : '')} ref={vp}>
            <div className="occ-stage" ref={box} onPointerDown={(e) => down(e, null)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
              <img src={src} alt="Imagem do card" draggable={false} onLoad={measure}
                style={zoom > 1 && baseW ? { width: baseW * zoom, maxWidth: 'none' } : undefined} />
              {shapes.map((s, i) => (
                <div key={i} className={'occ-rect' + (i === sel ? ' sel' : '')}
                  style={{ left: pct(s.left), top: pct(s.top), width: pct(s.width), height: pct(s.height) }}
                  onPointerDown={(e) => down(e, { idx: i })} aria-label={`Retângulo ${s.group}`}>
                  <span className="occ-label">{s.group}</span>
                  {i === sel && <span className="occ-handle" onPointerDown={(e) => down(e, { idx: i, handle: true })} aria-label="Mudar tamanho" />}
                </div>
              ))}
              {draft && (
                <div className="occ-rect drawing" style={{ left: pct(Math.min(draft.x0, draft.x)), top: pct(Math.min(draft.y0, draft.y)), width: pct(Math.abs(draft.x - draft.x0)), height: pct(Math.abs(draft.y - draft.y0)) }} />
              )}
            </div>
            </div>
            <div className="occ-foot">
              <div className="search-in" role="group" aria-label="Ao perguntar">
                <span className="mute">Ao perguntar:</span>
                <button type="button" className={'seg-btn' + (hideAll ? ' on' : '')} aria-pressed={hideAll} onClick={() => setMode(true)}>Esconder todos</button>
                <button type="button" className={'seg-btn' + (!hideAll ? ' on' : '')} aria-pressed={!hideAll} onClick={() => setMode(false)}>Só o perguntado</button>
              </div>
              <button type="button" className="link-btn" onClick={() => fileRef.current?.click()}>Trocar imagem</button>
            </div>
            <p className="hint">{new Set(shapes.map((s) => s.group)).size} cartões · retângulos com o mesmo número aparecem juntos.</p>
          </>
        )}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void pickImage(e.target.files?.[0])} aria-label="Arquivo de imagem" />
    </div>
  )
}
