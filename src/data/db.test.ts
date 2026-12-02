import { db, resetDb } from './db'

test('guarda e busca card por deck e nota por tag', async () => {
  await resetDb()
  await db.notes.put({ id: 'n1', notetypeId: 't', fields: ['a'], tags: ['GO::Obstetrícia::Puerpério'], claudeSeal: false, comment: '', mtime: 1 })
  await db.cards.put({ id: 'c1', noteId: 'n1', ord: 0, deckId: 'd1', state: 'review', suspended: false, buried: false, dueDay: 10, dueAt: null, newPosition: null, ivl: 5, ease: 2500, reps: 3, lapses: 0, stepIndex: 0, flag: 0, mtime: 1, stability: 5, difficulty: 5, lastReview: 1 })
  expect(await db.cards.where('deckId').equals('d1').count()).toBe(1)
  expect(await db.notes.where('tags').equals('GO::Obstetrícia::Puerpério').count()).toBe(1)
})

test('resetDb apaga tudo', async () => {
  await db.decks.put({ id: 'd1', name: 'X', configId: 'c' })
  await resetDb()
  expect(await db.decks.count()).toBe(0)
})
