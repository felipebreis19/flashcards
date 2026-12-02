import type { Card, Deck, DeckConfig, Note } from './model'

export type Scope = { kind: 'deck'; deckName: string } | { kind: 'tag'; tag: string }
export interface Counts { new: number; learning: number; review: number }
export interface DoneToday { newDone: number; revDone: number }

const LEARN_AHEAD_MS = 20 * 60_000

const under = (value: string, prefix: string) => {
  const v = value.toLowerCase(), p = prefix.toLowerCase()
  return v === p || v.startsWith(p + '::')
}

export function inScope(note: Note | undefined, deckName: string | undefined, scope: Scope): boolean {
  if (scope.kind === 'deck') return deckName !== undefined && under(deckName, scope.deckName)
  return !!note && note.tags.some((t) => under(t, scope.tag))
}

export function buildQueue(
  cards: Card[], notes: Map<string, Note>, decks: Deck[], configs: Map<string, DeckConfig>,
  scope: Scope, today: number, now: number, doneToday: Map<string, DoneToday>,
): { next: Card | null; counts: Counts } {
  const deckById = new Map(decks.map((d) => [d.id, d]))
  const learning: Card[] = [], reviewByDeck = new Map<string, Card[]>(), newByDeck = new Map<string, Card[]>()
  for (const c of cards) {
    if (c.suspended || c.buried) continue
    const deck = deckById.get(c.deckId)
    if (!inScope(notes.get(c.noteId), deck?.name, scope)) continue
    if (c.state === 'learning' || c.state === 'relearning') {
      if (c.dueAt !== null && c.dueAt <= now + LEARN_AHEAD_MS) learning.push(c)
    } else if (c.state === 'review') {
      if (c.dueDay !== null && c.dueDay <= today) (reviewByDeck.get(c.deckId) ?? reviewByDeck.set(c.deckId, []).get(c.deckId)!).push(c)
    } else {
      (newByDeck.get(c.deckId) ?? newByDeck.set(c.deckId, []).get(c.deckId)!).push(c)
    }
  }
  const limit = (byDeck: Map<string, Card[]>, kind: 'new' | 'rev') => {
    const out: Card[] = []
    for (const [deckId, list] of byDeck) {
      const cfg = configs.get(deckById.get(deckId)?.configId ?? '')
      const max = kind === 'new' ? cfg?.newPerDay ?? 20 : cfg?.reviewsPerDay ?? 200
      const done = kind === 'new' ? doneToday.get(deckId)?.newDone ?? 0 : doneToday.get(deckId)?.revDone ?? 0
      out.push(...list.slice(0, Math.max(0, max - done)))
    }
    return out
  }
  const byNewPos = (a: Card, b: Card) => (a.newPosition ?? 0) - (b.newPosition ?? 0) || a.id.localeCompare(b.id)
  for (const list of newByDeck.values()) list.sort(byNewPos)
  for (const list of reviewByDeck.values()) list.sort((a, b) => (a.dueDay ?? 0) - (b.dueDay ?? 0) || a.id.localeCompare(b.id))
  const reviews = limit(reviewByDeck, 'rev').sort((a, b) => (a.dueDay ?? 0) - (b.dueDay ?? 0) || a.id.localeCompare(b.id))
  const news = limit(newByDeck, 'new').sort(byNewPos)
  learning.sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0))
  const next = learning.find((c) => (c.dueAt ?? 0) <= now) ?? reviews[0] ?? news[0] ?? learning[0] ?? null
  return { next, counts: { new: news.length, learning: learning.length, review: reviews.length } }
}
