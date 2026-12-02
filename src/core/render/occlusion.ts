interface Shape { ord: number; left: number; top: number; width: number; height: number; oi: boolean }

const SHAPE = /\{\{c(\d+)::image-occlusion:(\w+):([^}]*)\}\}/g

function parseShapes(src: string): Shape[] {
  const shapes: Shape[] = []
  for (const m of src.matchAll(SHAPE)) {
    const props: Record<string, string> = {}
    for (const kv of m[3].split(':')) { const [k, v] = kv.split('='); if (k) props[k] = v ?? '' }
    let left = Number(props.left ?? 0), top = Number(props.top ?? 0), width = Number(props.width ?? 0), height = Number(props.height ?? 0)
    if (m[2] === 'ellipse' && props.rx) { width = Number(props.rx) * 2; height = Number(props.ry) * 2 }
    if (m[2] === 'polygon' && props.points) {
      const pts = props.points.trim().split(/\s+/).map((p) => p.split(',').map(Number))
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
      left = Math.min(...xs); top = Math.min(...ys); width = Math.max(...xs) - left; height = Math.max(...ys) - top
    }
    shapes.push({ ord: Number(m[1]) - 1, left, top, width, height, oi: props.oi === '1' })
  }
  return shapes
}

const pct = (x: number) => `${Math.round(x * 10000) / 100}%`

export function renderOcclusion(occlusion: string, image: string, ord: number, side: 'front' | 'back'): string {
  const masks = parseShapes(occlusion).flatMap((s) => {
    const active = s.ord === ord
    if (active && side === 'back') return []
    if (!active && !s.oi) return []
    const cls = active ? 'fc-io-mask active' : 'fc-io-mask'
    return [`<div class="${cls}" style="left:${pct(s.left)};top:${pct(s.top)};width:${pct(s.width)};height:${pct(s.height)}"></div>`]
  })
  return `<div class="fc-io">${image}${masks.join('')}</div>`
}
