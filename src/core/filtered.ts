import { dueKey, searchCards, type Collection } from './search'
import type { Card, FilteredDeck } from './model'

export const SORT_LABELS: Record<FilteredDeck['sortBy'], string> = {
  due: 'Mais atrasados primeiro', random: 'Aleatória', lapses: 'Mais esquecidos primeiro', added: 'Ordem de criação',
}

/** Embaralha de forma reprodutível (mesma semente = mesma ordem na sessão). */
function shuffle<T>(xs: T[], seed: number): T[] {
  const a = [...xs]
  let s = seed >>> 0 || 1
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Cards que o baralho filtrado reúne agora: busca, sem suspensos, na ordem e no limite escolhidos. */
export function filterPool(col: Collection, f: FilteredDeck, seed = 1): Card[] {
  const found = searchCards(col, f.query, {}).filter((c) => !c.suspended && !c.buried)
  let sorted: Card[]
  switch (f.sortBy) {
    case 'random': sorted = shuffle(found.sort((a, b) => a.id.localeCompare(b.id)), seed); break
    case 'lapses': sorted = found.sort((a, b) => b.lapses - a.lapses || dueKey(a) - dueKey(b)); break
    case 'added': sorted = found.sort((a, b) => (a.newPosition ?? 0) - (b.newPosition ?? 0) || a.id.localeCompare(b.id)); break
    default: sorted = found.sort((a, b) => dueKey(a) - dueKey(b) || a.id.localeCompare(b.id))
  }
  return sorted.slice(0, Math.max(1, f.cardLimit))
}
