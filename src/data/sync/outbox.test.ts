import { db, resetDb } from '../db'
import { enqueue, onLocalChange, pendingCount, putAndEnqueue } from './outbox'
import { card } from '../../test/fixtures'

beforeEach(resetDb)

test('gravar e enfileirar acontecem juntos', async () => {
  await putAndEnqueue('cards', [card('a'), card('b')])
  expect(await db.cards.count()).toBe(2)
  expect(await pendingCount()).toBe(2)
})

test('o mesmo card alterado várias vezes conta uma vez só', async () => {
  await putAndEnqueue('cards', [card('a')])
  await putAndEnqueue('cards', [card('a', { reps: 1 })])
  expect(await pendingCount()).toBe(1)
})

test('falha na transação não deixa nada na fila', async () => {
  await expect(db.transaction('rw', db.cards, db.outbox, async () => {
    await db.cards.put(card('a'))
    await enqueue('cards', ['a'])
    throw new Error('boom')
  })).rejects.toThrow('boom')
  expect(await pendingCount()).toBe(0)
})

test('avisa quem escuta depois de cada mudança', async () => {
  const seen: number[] = []
  const off = onLocalChange(() => seen.push(1))
  await putAndEnqueue('cards', [card('a')])
  off()
  await putAndEnqueue('cards', [card('b')])
  expect(seen).toEqual([1])
})

test('o banco na versão 2 tem outbox e noteHistory', () => {
  expect(db.verno).toBeGreaterThanOrEqual(2)
  expect(db.tables.map((t) => t.name)).toEqual(expect.arrayContaining(['outbox', 'noteHistory']))
})
