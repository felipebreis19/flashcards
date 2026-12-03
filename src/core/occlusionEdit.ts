/** Retângulos da oclusão de imagem (formato do Anki), para o editor visual. */
export interface OccShape {
  /** número do grupo: c1 = 1. Retângulos com o mesmo número aparecem e somem juntos */
  group: number
  left: number; top: number; width: number; height: number
  /** true = esconde todos e pergunta um; false = esconde só o que está sendo perguntado */
  hideAll: boolean
  /** texto original, mantido enquanto a forma não for mexida (polígonos e elipses do Anki) */
  raw?: string
}

const SHAPE = /\{\{c(\d+)::image-occlusion:(\w+):([^}]*)\}\}/g

export function parseOcclusionShapes(src: string): OccShape[] {
  const out: OccShape[] = []
  for (const m of src.matchAll(SHAPE)) {
    const p: Record<string, string> = {}
    for (const kv of m[3].split(':')) { const [k, v] = kv.split('='); if (k) p[k] = v ?? '' }
    let left = Number(p.left ?? 0), top = Number(p.top ?? 0), width = Number(p.width ?? 0), height = Number(p.height ?? 0)
    if (m[2] === 'ellipse' && p.rx) { width = Number(p.rx) * 2; height = Number(p.ry) * 2 }
    if (m[2] === 'polygon' && p.points) {
      const pts = p.points.trim().split(/\s+/).map((x) => x.split(',').map(Number))
      const xs = pts.map((x) => x[0]), ys = pts.map((x) => x[1])
      left = Math.min(...xs); top = Math.min(...ys); width = Math.max(...xs) - left; height = Math.max(...ys) - top
    }
    out.push({ group: Number(m[1]), left, top, width, height, hideAll: p.oi === '1', raw: m[2] === 'rect' ? undefined : m[0] })
  }
  return out
}

const n4 = (x: number) => String(Math.round(Math.min(1, Math.max(0, x)) * 10000) / 10000).replace(/^0\./, '.')

export function serializeOcclusionShapes(shapes: OccShape[]): string {
  return shapes.map((s) => s.raw
    ?? `{{c${s.group}::image-occlusion:rect:left=${n4(s.left)}:top=${n4(s.top)}:width=${n4(s.width)}:height=${n4(s.height)}:oi=${s.hideAll ? 1 : 0}}}`).join('<br>')
}

/** Grupos (ords, a partir de 0) que viram cartões. */
export function occlusionOrds(src: string): number[] {
  return [...new Set(parseOcclusionShapes(src).map((s) => s.group - 1))].sort((a, b) => a - b)
}
