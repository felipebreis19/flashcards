import { buildQueue, type Scope } from './queue'
import { card, cfg, decks, note } from '../test/fixtures'
import type { Card, Note } from './model'

const today = 20000
const now = 1_000_000_000_000
const configs = new Map([['cfg', cfg]])
function run(cards: Card[], notes: Note[], scope: Scope, done = new Map()) {
  return buildQueue(cards, new Map(notes.map((n) => [n.id, n])), decks, configs, scope, today, now, done)
}
const goDeck: Scope = { kind: 'deck', deckName: 'Cards do Sucesso::3 GO' }

test('ordem: learning vencido primeiro; com 1 novo e 1 revisão, começa pela revisão', () => {
  const cards = [card('n', { newPosition: 1 }), card('r', { state: 'review', dueDay: today, ivl: 3 }), card('l', { state: 'learning', dueAt: now - 1 })]
  const q = run(cards, cards.map((c) => note(c.noteId)), goDeck)
  expect(q.next?.id).toBe('l')
  expect(q.counts).toEqual({ new: 1, learning: 1, review: 1 })
  const q2 = run(cards.filter((c) => c.id !== 'l'), cards.map((c) => note(c.noteId)), goDeck)
  expect(q2.next?.id).toBe('r')
})

test('escopo de baralho inclui sub-baralhos', () => {
  const cards = [card('a', { deckId: 'go' }), card('b', { deckId: 'cm' })]
  const q = run(cards, cards.map((c) => note(c.noteId)), { kind: 'deck', deckName: 'Cards do Sucesso' })
  expect(q.counts.new).toBe(2)
})

test('escopo de tag inclui sub-tags e cards de baralhos diferentes', () => {
  const cards = [card('a', { deckId: 'go' }), card('b', { deckId: 'cm' }), card('c', { deckId: 'cm' })]
  const notes = [note('n-a', ['GO::Obstetrícia::Puerpério']), note('n-b', ['GO::Obstetrícia']), note('n-c', ['GO::Obstetricia2'])]
  const q = run(cards, notes, { kind: 'tag', tag: 'GO::Obstetrícia' })
  expect(q.counts.new).toBe(2)
})

test('suspensos e enterrados ficam fora', () => {
  const cards = [card('a', { suspended: true }), card('b', { buried: true })]
  expect(run(cards, cards.map((c) => note(c.noteId)), goDeck).next).toBeNull()
})

test('review futuro e learning futuro ficam fora', () => {
  const cards = [card('a', { state: 'review', dueDay: today + 1 }), card('b', { state: 'learning', dueAt: now + 3_600_000 })]
  const q = run(cards, cards.map((c) => note(c.noteId)), goDeck)
  expect(q.counts).toEqual({ new: 0, learning: 0, review: 0 })
})

test('limite de 20 novos por dia vale por baralho, também estudando por tag', () => {
  const cards = Array.from({ length: 30 }, (_, i) => card('x' + i, { newPosition: i }))
  const notes = cards.map((c) => note(c.noteId, ['GO::Geral']))
  const done = new Map([['go', { newDone: 15, revDone: 0 }]])
  expect(run(cards, notes, { kind: 'tag', tag: 'GO' }, done).counts.new).toBe(5)
})

test('baralho pai limita o total de novos como no Anki (20, não 20 por sub-baralho)', () => {
  const cards = [...Array.from({ length: 15 }, (_, i) => card('g' + i, { deckId: 'go', newPosition: i })),
    ...Array.from({ length: 15 }, (_, i) => card('c' + i, { deckId: 'cm', newPosition: 100 + i }))]
  const q = run(cards, cards.map((c) => note(c.noteId, ['X'])), { kind: 'deck', deckName: 'Cards do Sucesso' })
  expect(q.counts.new).toBe(20)
})

test('estudo por tag também respeita o limite total de 20 novos', () => {
  const cards = [...Array.from({ length: 15 }, (_, i) => card('g' + i, { deckId: 'go', newPosition: i })),
    ...Array.from({ length: 15 }, (_, i) => card('c' + i, { deckId: 'cm', newPosition: 100 + i }))]
  const q = run(cards, cards.map((c) => note(c.noteId, ['X'])), { kind: 'tag', tag: 'X' })
  expect(q.counts.new).toBe(20)
})

test('novos entram espalhados no meio das revisões, não só no fim', () => {
  let cards: Card[] = [
    ...Array.from({ length: 20 }, (_, i) => card('r' + i, { state: 'review', dueDay: today, ivl: 3 })),
    ...Array.from({ length: 5 }, (_, i) => card('n' + i, { newPosition: i })),
  ]
  const notes = cards.map((c) => note(c.noteId))
  const order: string[] = []
  const done = new Map([['go', { newDone: 0, revDone: 0 }]])
  for (let i = 0; i < 25; i++) {
    const q = run(cards, notes, goDeck, done)
    const c = q.next!
    order.push(c.state === 'new' ? 'N' : 'R')
    if (c.state === 'new') done.get('go')!.newDone++
    else done.get('go')!.revDone++
    cards = cards.filter((x) => x.id !== c.id)
  }
  expect(order[0]).toBe('R')
  expect(order.slice(0, 10).filter((x) => x === 'N').length).toBeGreaterThanOrEqual(1)
  expect(order.slice(0, 15).filter((x) => x === 'N').length).toBeGreaterThanOrEqual(2)
  expect(order.filter((x) => x === 'N')).toHaveLength(5)
  expect(order.slice(-5).every((x) => x === 'N')).toBe(false)
})
