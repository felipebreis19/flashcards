import { db, resetDb } from './db'
import { setDesiredRetention, startSession } from './study'
import { card, cfg, decks, note } from '../test/fixtures'
import { studyDay } from '../core/days'

const now = new Date('2026-12-02T12:00:00-03:00').getTime()

beforeEach(async () => {
  await resetDb()
  await db.decks.bulkPut(decks)
  await db.deckConfigs.put(cfg)
  await db.notes.put(note('n-r', ['GO::Obstetrícia::Puerpério']))
  await db.cards.put(card('r', { state: 'review', dueDay: studyDay(now), ivl: 5, newPosition: null }))
})

test('responder pela tag tira o card das pendências do baralho', async () => {
  const s = await startSession({ kind: 'tag', tag: 'GO::Obstetrícia' }, () => now)
  expect(s.current?.id).toBe('r')
  await s.answer(3)
  const deck = await startSession({ kind: 'deck', deckName: 'Cards do Sucesso::3 GO' }, () => now)
  expect(deck.counts.review).toBe(0)
  expect(await db.revlog.count()).toBe(1)
  expect((await db.cards.get('r'))?.ivl).toBeGreaterThan(5)
})

test('sessão conta os feitos e avança', async () => {
  const s = await startSession({ kind: 'deck', deckName: 'Cards do Sucesso' }, () => now)
  await s.answer(3)
  expect(s.doneInSession).toBe(1)
  expect(s.current).toBeNull()
})

test('toque duplo em Bom registra uma resposta só', async () => {
  const s = await startSession({ kind: 'deck', deckName: 'Cards do Sucesso' }, () => now)
  await Promise.all([s.answer(3), s.answer(3)])
  expect(await db.revlog.count()).toBe(1)
  expect((await db.cards.get('r'))?.reps).toBe(1)
})

test('mudar a retenção vale para os configs e não mexe nos vencimentos', async () => {
  const before = (await db.cards.get('r'))!.dueDay
  await setDesiredRetention(0.95)
  expect((await db.deckConfigs.toArray()).every((c) => c.desiredRetention === 0.95)).toBe(true)
  expect((await db.cards.get('r'))!.dueDay).toBe(before)
})

test('a resposta guarda o tempo gasto, com teto de 60 s', async () => {
  const s = await startSession({ kind: 'deck', deckName: 'Cards do Sucesso' }, () => now)
  await s.answer(3, 125_000)
  expect((await db.revlog.toArray())[0].timeMs).toBe(60_000)
})

test('responder enfileira o card e a revisão para a sincronização', async () => {
  const s = await startSession({ kind: 'deck', deckName: 'Cards do Sucesso' }, () => now)
  await s.answer(3)
  const q = await db.outbox.toArray()
  expect(q.map((e) => `${e.table}:${e.key}`).sort()).toEqual(['cards:r', `revlog:${(await db.revlog.toArray())[0].id}`])
  expect(q.find((e) => e.table === 'cards')?.base).toBe(0)
})

test('mudar a retenção enfileira as opções de baralho', async () => {
  await setDesiredRetention(0.85)
  expect((await db.outbox.toArray()).map((e) => `${e.table}:${e.key}`)).toEqual(['deckConfigs:cfg'])
})

test('voltar desfaz só a última resposta, uma vez', async () => {
  const s = await startSession({ kind: 'deck', deckName: 'Cards do Sucesso' }, () => now)
  expect(s.canUndo).toBe(false)
  await s.answer(1)
  expect(s.canUndo).toBe(true)
  const logId = (await db.revlog.toArray())[0].id
  expect(await s.undo()).toBe(true)
  expect(s.current?.id).toBe('r')
  expect(s.doneInSession).toBe(0)
  expect(s.counts.review).toBe(1)
  expect(await db.revlog.count()).toBe(0)
  expect(await db.cards.get('r')).toMatchObject({ state: 'review', ivl: 5, dueDay: studyDay(now) })
  expect(await db.outbox.where('[table+key]').equals(['revlog', logId]).count()).toBe(1)
  expect(s.canUndo).toBe(false)
  expect(await s.undo()).toBe(false)
  await s.answer(3)
  expect((await db.cards.get('r'))!.ivl).toBeGreaterThan(5)
})
