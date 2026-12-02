import { areaOf, byArea, categorize, forecast, hardest, lastEaseByCard, minutesOn, reviewsPerDay, streak, trueRetention } from './stats'
import { studyDay } from './days'
import { card, note } from '../test/fixtures'
import type { RevlogEntry } from './model'

const t0 = new Date('2026-12-02T12:00:00-03:00').getTime()
const today = studyDay(t0)
const DAY = 86_400_000
const log = (cardId: string, daysAgo: number, ease: 1 | 2 | 3 | 4, kind: RevlogEntry['kind'] = 'review', timeMs = 0): RevlogEntry =>
  ({ id: t0 - daysAgo * DAY + Math.floor(Math.random() * 1000), cardId, ease, kind, ivl: 1, lastIvl: 1, ease_factor: 2500, timeMs })

test('categorias', () => {
  expect(categorize(card('a'), undefined)).toBe('new')
  expect(categorize(card('a', { state: 'learning' }), 3)).toBe('learning')
  expect(categorize(card('a', { state: 'review', ivl: 10 }), 3)).toBe('learning')
  expect(categorize(card('a', { state: 'review', ivl: 21 }), 3)).toBe('mature')
  expect(categorize(card('a', { state: 'relearning' }), 1)).toBe('forgotten')
  expect(categorize(card('a', { state: 'review', ivl: 40 }), 1)).toBe('forgotten')
})

test('última resposta por card', () => {
  const m = lastEaseByCard([log('a', 3, 3), log('a', 1, 1), log('b', 2, 4)])
  expect(m.get('a')).toBe(1)
  expect(m.get('b')).toBe(4)
})

test('revisões por dia com zeros nos dias vazios', () => {
  expect(reviewsPerDay([log('a', 0, 3), log('b', 0, 1), log('c', 2, 3)], today, 4)).toEqual([0, 1, 0, 2])
})

test('previsão: atrasados entram em hoje', () => {
  const cards = [card('a', { state: 'review', dueDay: today - 5 }), card('b', { state: 'review', dueDay: today }), card('c', { state: 'review', dueDay: today + 2 }), card('d')]
  expect(forecast(cards, today, 3)).toEqual([2, 0, 1])
})

test('taxa real de acerto só conta revisões', () => {
  expect(trueRetention([log('a', 1, 3), log('b', 1, 1), log('c', 1, 2), log('d', 1, 1, 'learn'), log('e', 40, 1)], today, 30)).toEqual({ passed: 2, total: 3 })
})

test('sequência de dias até hoje (ou até ontem se hoje ainda não estudou)', () => {
  expect(streak([log('a', 0, 3), log('a', 1, 3), log('a', 2, 3), log('a', 4, 3)], today)).toBe(3)
  expect(streak([log('a', 1, 3), log('a', 2, 3)], today)).toBe(2)
  expect(streak([log('a', 3, 3)], today)).toBe(0)
})

test('área vem do primeiro nível da tag Medway', () => {
  expect(areaOf(note('n', ['IAMSPE::alta', 'GO::Obstetrícia::Puerpério']))).toBe('GO')
  expect(areaOf(note('n', ['Claude']))).toBeNull()
})

test('quadro por área ignora notas sem área', () => {
  const notes = [note('n-a', ['GO::X']), note('n-b', ['CM::Y']), note('n-c', [])]
  const cards = [card('a'), card('b', { state: 'review', ivl: 30 }), card('c')]
  const r = byArea(cards, new Map(notes.map((n) => [n.id, n])), new Map([['b', 3]]))
  expect(r.GO.new).toBe(1)
  expect(r.CM.mature).toBe(1)
  expect(Object.keys(r).sort()).toEqual(['CM', 'GO'])
})

test('mais esquecidos ordenados por lapsos', () => {
  const r = hardest([card('a', { lapses: 2 }), card('b', { lapses: 7 }), card('c', { lapses: 0 })], 2)
  expect(r.map((c) => c.id)).toEqual(['b', 'a'])
})

test('minutos estudados no dia', () => {
  expect(minutesOn([log('a', 0, 3, 'review', 90_000), log('b', 0, 3, 'review', 30_000), log('c', 1, 3, 'review', 600_000)], today)).toBe(2)
})

test('card novo errado na primeira vez está aprendendo, não esquecido', () => {
  expect(categorize(card('a', { state: 'learning' }), 1)).toBe('learning')
})

test('dominado = memória que dura 21 dias ou mais (estabilidade do FSRS), não importa a retenção escolhida', () => {
  expect(categorize(card('a', { state: 'review', ivl: 15, stability: 25 }), 3)).toBe('mature')
  expect(categorize(card('a', { state: 'review', ivl: 30, stability: 12 }), 3)).toBe('learning')
  expect(categorize(card('a', { state: 'review', ivl: 30, stability: null }), 3)).toBe('mature')
})
