/**
 * Omissões no formato do Anki, inclusive aninhadas:
 * "{{c1::abaixo do percentil {{c2::3}}}}" → card 1 esconde a frase toda; card 2 esconde só o "3".
 */
type Node = string | { ord: number; body: Node[]; hint?: string }

const OPEN = /^\{\{c(\d+)::/

/** Lê nós até "}}" (se dentro de uma omissão) ou até o fim. */
function parse(src: string, i: number, inside: boolean): { nodes: Node[]; i: number; closed: boolean } {
  const nodes: Node[] = []
  let text = ''
  const flush = () => { if (text) { nodes.push(text); text = '' } }
  while (i < src.length) {
    if (src.startsWith('{{', i)) {
      const m = OPEN.exec(src.slice(i))
      if (m) {
        const inner = parse(src, i + m[0].length, true)
        if (inner.closed) {
          flush()
          const { body, hint } = splitHint(inner.nodes)
          nodes.push({ ord: Number(m[1]) - 1, body, hint })
          i = inner.i
          continue
        }
      }
    }
    if (inside && src.startsWith('}}', i)) { flush(); return { nodes, i: i + 2, closed: true } }
    text += src[i++]
  }
  flush()
  return { nodes, i, closed: false }
}

/** A dica vem depois de "::" no nível da própria omissão (não dentro de uma aninhada). */
function splitHint(nodes: Node[]): { body: Node[]; hint?: string } {
  for (let k = 0; k < nodes.length; k++) {
    const n = nodes[k]
    if (typeof n !== 'string') continue
    const at = n.indexOf('::')
    if (at < 0) continue
    const body = [...nodes.slice(0, k), n.slice(0, at)].filter((x) => x !== '')
    const hint = n.slice(at + 2) + nodes.slice(k + 1).map(plain).join('')
    return { body, hint }
  }
  return { body: nodes }
}

/** Texto sem marcação de omissão (dicas descartadas). */
function plain(n: Node): string {
  return typeof n === 'string' ? n : n.body.map(plain).join('')
}

function collect(nodes: Node[], set: Set<number>) {
  for (const n of nodes) if (typeof n !== 'string') { set.add(n.ord); collect(n.body, set) }
}

export function clozeOrds(src: string): number[] {
  const set = new Set<number>()
  collect(parse(src, 0, false).nodes, set)
  return [...set].sort((a, b) => a - b)
}

function render(nodes: Node[], ord: number, side: 'front' | 'back'): string {
  return nodes.map((n) => {
    if (typeof n === 'string') return n
    if (n.ord !== ord) return render(n.body, ord, side)
    if (side === 'back') return `<span class="fc-resolved">${render(n.body, ord, side)}</span>`
    return `<span class="fc-cloze">[${n.hint ?? '…'}]</span>`
  }).join('')
}

export function renderCloze(src: string, ord: number, side: 'front' | 'back'): string {
  return render(parse(src, 0, false).nodes, ord, side)
}

/** Texto com as omissões abertas (sem chaves nem dicas), para busca e colunas. */
export function clozeStrip(src: string): string {
  return parse(src, 0, false).nodes.map(plain).join('')
}

/** Conteúdo de cada omissão do card `ord`, em texto com chaves removidas. */
export function clozeAnswers(src: string, ord: number): string[] {
  const out: string[] = []
  const walk = (nodes: Node[]) => nodes.forEach((n) => {
    if (typeof n === 'string') return
    if (n.ord === ord) out.push(n.body.map(plain).join(''))
    else walk(n.body)
  })
  walk(parse(src, 0, false).nodes)
  return out
}
