const CLOZE = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g

export function clozeOrds(src: string): number[] {
  const set = new Set<number>()
  for (const m of src.matchAll(CLOZE)) set.add(Number(m[1]) - 1)
  return [...set].sort((a, b) => a - b)
}

export function renderCloze(src: string, ord: number, side: 'front' | 'back'): string {
  return src.replace(CLOZE, (_all, num: string, body: string, hint?: string) => {
    if (Number(num) - 1 !== ord) return body
    if (side === 'back') return `<span class="fc-resolved">${body}</span>`
    return `<span class="fc-cloze">[${hint ?? '…'}]</span>`
  })
}
