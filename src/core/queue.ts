import type { Card, Deck, DeckConfig, Note } from './model'

export type Scope = { kind: 'deck'; deckName: string } | { kind: 'tag'; tag: string } | { kind: 'filter'; filterId: string; name: string }
export interface Counts { new: number; learning: number; review: number }
export interface DoneToday { newDone: number; revDone: number }

const LEARN_AHEAD_MS = 20 * 60_000

const under = (value: string, prefix: string) => {
  const v = value.toLowerCase(), p = prefix.toLowerCase()
  return v === p || v.startsWith(p + '::')
}

export function inScope(note: Note | undefined, deckName: string | undefined, scope: Scope): boolean {
  if (scope.kind === 'deck') return deckName !== undefined && under(deckName, scope.deckName)
  if (scope.kind === 'filter') return false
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
  // Limite total do escopo, como o baralho selecionado no Anki v3: o baralho do escopo (ou, numa tag, a opção dos cards envolvidos).
  const scopeDeck = scope.kind === 'deck' ? decks.find((d) => d.name.toLowerCase() === scope.deckName.toLowerCase()) : undefined
  const involved = new Set([...newByDeck.keys(), ...reviewByDeck.keys()])
  const firstInvolved = [...involved].map((id) => deckById.get(id)).find(Boolean)
  const scopeCfg = configs.get((scopeDeck ?? firstInvolved)?.configId ?? '')
  const doneIn = (k: keyof DoneToday) => [...doneToday.entries()].filter(([id]) => scopeDeck ? under(deckById.get(id)?.name ?? '', scopeDeck.name) : involved.has(id))
    .reduce((sum, [, d]) => sum + d[k], 0)
  const capNew = Math.max(0, (scopeCfg?.newPerDay ?? 20) - doneIn('newDone'))
  const capRev = Math.max(0, (scopeCfg?.reviewsPerDay ?? 200) - doneIn('revDone'))
  const reviews = limit(reviewByDeck, 'rev').sort((a, b) => (a.dueDay ?? 0) - (b.dueDay ?? 0) || a.id.localeCompare(b.id)).slice(0, capRev)
  const news = limit(newByDeck, 'new').sort(byNewPos).slice(0, capNew)
  learning.sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0))
  // novos misturados às revisões (como o Anki): a fração de novos feitos acompanha a de revisões feitas
  const nd = doneIn('newDone'), rd = doneIn('revDone')
  const newTurn = news.length > 0 && (reviews.length === 0 || (nd + 1) / (nd + news.length) < (rd + 1) / (rd + reviews.length))
  const next = learning.find((c) => (c.dueAt ?? 0) <= now) ?? (newTurn ? news[0] : reviews[0]) ?? news[0] ?? learning[0] ?? null
  return { next, counts: { new: news.length, learning: learning.length, review: reviews.length } }
}

/**
 * Fila do baralho filtrado: os cards da seleção aparecem mesmo sem estar vencidos, uma vez cada,
 * na ordem escolhida. Quem volta para "aprendendo" segue os passos normais. Sem limite diário.
 */
export function buildFilteredQueue(pool: Card[], cardById: Map<string, Card>, answered: Set<string>, now: number): { next: Card | null; counts: Counts } {
  const learning: Card[] = [], rest: Card[] = []
  for (const p of pool) {
    const c = cardById.get(p.id)
    if (!c || c.suspended || c.buried) continue
    if (c.state === 'learning' || c.state === 'relearning') {
      if (c.dueAt !== null && (c.dueAt <= now + LEARN_AHEAD_MS || !answered.has(c.id))) learning.push(c)
    } else if (!answered.has(c.id)) rest.push(c)
  }
  learning.sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0))
  const next = learning.find((c) => (c.dueAt ?? 0) <= now || !answered.has(c.id)) ?? rest[0] ?? learning[0] ?? null
  return {
    next,
    counts: { new: rest.filter((c) => c.state === 'new').length, learning: learning.length, review: rest.filter((c) => c.state === 'review').length },
  }
}
