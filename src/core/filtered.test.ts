import { filterPool } from './filtered'
import { buildFilteredQueue } from './queue'
import { card, decks, note } from '../test/fixtures'
import type { Collection } from './search'
import type { FilteredDeck } from './model'

const col = (): Collection => ({
  cards: [
    card('a', { state: 'review', dueDay: 30, flag: 1, lapses: 1 }),
    card('b', { state: 'review', dueDay: 10, flag: 1, lapses: 5 }),
    card('c', { flag: 1, newPosition: 3 }),
    card('d', { state: 'review', dueDay: 5 }),
    card('e', { state: 'review', dueDay: 1, flag: 1, suspended: true }),
  ],
  notes: new Map(['a', 'b', 'c', 'd', 'e'].map((x) => [`n-${x}`, note(`n-${x}`, ['GO'])])),
  decks: new Map(decks.map((d) => [d.id, d])),
  notetypes: new Map(),
})
const f = (p: Partial<FilteredDeck>): FilteredDeck => ({ id: 'f', name: 'Importantes', query: 'is:importante', cardLimit: 100, sortBy: 'due', mtime: 0, ...p })

test('seleção: busca, sem suspensos, ordem e limite', () => {
  expect(filterPool(col(), f({})).map((c) => c.id)).toEqual(['b', 'a', 'c'])
  expect(filterPool(col(), f({ sortBy: 'lapses' })).map((c) => c.id)).toEqual(['b', 'a', 'c'])
  expect(filterPool(col(), f({ cardLimit: 1 })).map((c) => c.id)).toEqual(['b'])
  const r1 = filterPool(col(), f({ sortBy: 'random' }), 7).map((c) => c.id)
  expect(filterPool(col(), f({ sortBy: 'random' }), 7).map((c) => c.id)).toEqual(r1)
})

test('fila do filtrado: mostra mesmo sem vencer, uma vez cada; quem erra volta pelos passos', () => {
  const pool = filterPool(col(), f({}))
  const byId = new Map(col().cards.map((c) => [c.id, c]))
  const answered = new Set<string>()
  let q = buildFilteredQueue(pool, byId, answered, 1000)
  expect(q.next?.id).toBe('b')
  expect(q.counts).toEqual({ new: 1, learning: 0, review: 2 })
  answered.add('b'); byId.set('b', { ...byId.get('b')!, state: 'relearning', dueAt: 1000 + 600_000 })
  q = buildFilteredQueue(pool, byId, answered, 1000)
  expect(q.next?.id).toBe('a')
  expect(q.counts.learning).toBe(1)
  answered.add('a'); answered.add('c')
  q = buildFilteredQueue(pool, byId, answered, 1000)
  expect(q.next?.id).toBe('b') // só resta o que está reaprendendo
})
