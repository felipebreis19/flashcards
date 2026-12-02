import { studyDay } from './days'
import type { Card, Ease, Note, RevlogEntry } from './model'

export type CardCategory = 'new' | 'learning' | 'mature' | 'forgotten'
export const CATEGORIES: CardCategory[] = ['new', 'learning', 'mature', 'forgotten']
export const AREAS = ['GO', 'CIR', 'CM', 'PED', 'PREV']
const MATURE_IVL = 21

export function categorize(card: Card, lastEase: Ease | undefined): CardCategory {
  if (card.state === 'new') return 'new'
  // Esquecido = já tinha sido aprendido: em reaprendizado, ou em revisão com a última resposta "Errei".
  if (card.state === 'relearning' || (card.state === 'review' && lastEase === 1)) return 'forgotten'
  // Dominado: o FSRS estima que a memória ainda está em 90% depois de 21 dias sem revisar (estabilidade ≥ 21).
  if (card.state === 'review' && (card.stability ?? card.ivl) >= MATURE_IVL) return 'mature'
  return 'learning'
}

export function lastEaseByCard(revlog: RevlogEntry[]): Map<string, Ease> {
  const last = new Map<string, RevlogEntry>()
  for (const r of revlog) {
    const prev = last.get(r.cardId)
    if (!prev || r.id > prev.id) last.set(r.cardId, r)
  }
  return new Map([...last].map(([id, r]) => [id, r.ease]))
}

/** Revisões por dia, do mais antigo (today-days+1) até hoje. */
export function reviewsPerDay(revlog: RevlogEntry[], today: number, days: number): number[] {
  const out = new Array(days).fill(0)
  for (const r of revlog) {
    const i = days - 1 - (today - studyDay(r.id))
    if (i >= 0 && i < days) out[i]++
  }
  return out
}

/** Reviews vencendo por dia a partir de hoje; atrasados entram em hoje. */
export function forecast(cards: Card[], today: number, days: number): number[] {
  const out = new Array(days).fill(0)
  for (const c of cards) {
    if (c.state !== 'review' || c.dueDay === null || c.suspended) continue
    const i = Math.max(0, c.dueDay - today)
    if (i < days) out[i]++
  }
  return out
}

export function trueRetention(revlog: RevlogEntry[], today: number, days: number): { passed: number; total: number } {
  let passed = 0, total = 0
  for (const r of revlog) {
    if (r.kind !== 'review' || today - studyDay(r.id) >= days) continue
    total++
    if (r.ease > 1) passed++
  }
  return { passed, total }
}

export function streak(revlog: RevlogEntry[], today: number): number {
  const days = new Set(revlog.map((r) => studyDay(r.id)))
  let d = days.has(today) ? today : today - 1
  let n = 0
  while (days.has(d)) { n++; d-- }
  return n
}

export function areaOf(note: Note): string | null {
  for (const t of note.tags) {
    const root = t.split('::')[0].toUpperCase()
    if (t.includes('::') && AREAS.includes(root)) return root
  }
  return null
}

export function byArea(cards: Card[], notes: Map<string, Note>, lastEase: Map<string, Ease>): Record<string, Record<CardCategory, number>> {
  const out: Record<string, Record<CardCategory, number>> = {}
  for (const c of cards) {
    const n = notes.get(c.noteId)
    const area = n ? areaOf(n) : null
    if (!area) continue
    out[area] ??= { new: 0, learning: 0, mature: 0, forgotten: 0 }
    out[area][categorize(c, lastEase.get(c.id))]++
  }
  return out
}

export function hardest(cards: Card[], n: number): Card[] {
  return cards.filter((c) => c.lapses > 0).sort((a, b) => b.lapses - a.lapses || a.id.localeCompare(b.id)).slice(0, n)
}

export function minutesOn(revlog: RevlogEntry[], day: number): number {
  const ms = revlog.filter((r) => studyDay(r.id) === day).reduce((s, r) => s + r.timeMs, 0)
  return Math.round(ms / 60_000)
}
