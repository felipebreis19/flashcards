import { db, resetDb } from './db'
import { deleteNote, loadCollection, saveNote, updateCards } from './browse'
import { card, note } from '../test/fixtures'
import type { Notetype } from '../core/model'

const cloze: Notetype = { id: 'cloze', name: 'Omissão', kind: 'cloze', fieldNames: ['Texto', 'Verso Extra'], templates: [{ name: 'Omissão', front: '', back: '' }], css: '' }

beforeEach(async () => {
  await resetDb()
  await db.notetypes.put(cloze)
  await db.notes.put(note('n-a', ['GO'], { notetypeId: 'cloze', fields: ['{{c1::a}}', ''] }))
  await db.cards.bulkPut([card('a', { deckId: 'go', newPosition: 7 }), card('z', { noteId: 'n-z', newPosition: 9 })])
})

test('salvar nota grava mtime novo e enfileira para sincronizar', async () => {
  const n = (await db.notes.get('n-a'))!
  const { note: saved } = await saveNote({ ...n, tags: ['GO', 'CIR'] }, () => 5000)
  expect(saved.mtime).toBe(5000)
  expect((await db.notes.get('n-a'))!.tags).toEqual(['GO', 'CIR'])
  expect(await db.outbox.where('[table+key]').equals(['notes', 'n-a']).count()).toBe(1)
})

test('lacuna nova numa omissão cria o cartão no mesmo baralho, no fim dos novos', async () => {
  const n = (await db.notes.get('n-a'))!
  const { newCards } = await saveNote({ ...n, fields: ['{{c1::a}} {{c2::b}}', ''] }, () => 1)
  expect(newCards).toHaveLength(1)
  const c = (await db.cards.get('n-a:1'))!
  expect(c).toMatchObject({ ord: 1, deckId: 'go', state: 'new', newPosition: 10 })
})

test('bandeira, suspender e mudar de baralho', async () => {
  await updateCards(['a'], { flag: 2, suspended: true, deckId: 'cm' }, () => 77)
  expect(await db.cards.get('a')).toMatchObject({ flag: 2, suspended: true, deckId: 'cm', mtime: 77 })
  expect(await db.outbox.where('[table+key]').equals(['cards', 'a']).count()).toBe(1)
})

test('apagar nota remove os cartões e avisa a nuvem', async () => {
  await deleteNote('n-a')
  expect(await db.notes.get('n-a')).toBeUndefined()
  expect(await db.cards.get('a')).toBeUndefined()
  expect(await db.outbox.where('[table+key]').equals(['cards', 'a']).count()).toBe(1)
  expect((await loadCollection()).cards.map((c) => c.id)).toEqual(['z'])
})
