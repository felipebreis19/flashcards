import { db, resetDb } from './db'
import { deleteNote, loadCollection, saveNote, setNoteSuspended, updateCards } from './browse'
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

test('filtrado: salvar enfileira; apagar não mexe nos cards', async () => {
  const { saveFilteredDeck, deleteFilteredDeck } = await import('./filtered')
  const f = await saveFilteredDeck({ name: ' Roxos ', query: 'flag:7', cardLimit: 50, sortBy: 'random' }, () => 3)
  expect(f).toMatchObject({ name: 'Roxos', cardLimit: 50, mtime: 3 })
  expect(await db.outbox.where('[table+key]').equals(['filteredDecks', f.id]).count()).toBe(1)
  await deleteFilteredDeck(f.id)
  expect(await db.filteredDecks.count()).toBe(0)
  expect(await db.cards.count()).toBe(2)
  await expect(saveFilteredDeck({ name: 'x', query: ' ', cardLimit: 1, sortBy: 'due' })).rejects.toThrow(/busca/)
})

test('oclusão: grupo novo cria cartão; grupo apagado leva o cartão junto', async () => {
  const io: Notetype = { id: 'io', name: 'Oclusão', kind: 'image-occlusion', fieldNames: ['Oclusão', 'Imagem', 'Cabeçalho', 'Verso Extra'], templates: [{ name: 'O', front: '', back: '' }], css: '', extraFieldIndex: 3 }
  await db.notetypes.put(io)
  const r = (g: number) => `{{c${g}::image-occlusion:rect:left=.1:top=.1:width=.2:height=.2:oi=1}}`
  await db.notes.put(note('n-io', [], { notetypeId: 'io', fields: [r(1) + '<br>' + r(2), '<img src="x.png">', '', ''] }))
  await db.cards.bulkPut([card('io0', { noteId: 'n-io', ord: 0, deckId: 'go' }), card('io1', { noteId: 'n-io', ord: 1, deckId: 'go' })])
  const n = (await db.notes.get('n-io'))!
  const { newCards, removedCards } = await saveNote({ ...n, fields: [r(1) + '<br>' + r(3), n.fields[1], '', ''] })
  expect(newCards.map((c) => [c.ord, c.deckId])).toEqual([[2, 'go']])
  expect(removedCards).toEqual(['io1'])
  expect(await db.cards.get('io1')).toBeUndefined()
  expect(await db.outbox.where('[table+key]').equals(['cards', 'io1']).count()).toBe(1)
})

test('suspender uma omissão suspende todos os cartões da mesma nota, e só eles', async () => {
  await db.cards.bulkPut([card('a2', { noteId: 'n-a', ord: 1 }), card('a3', { noteId: 'n-a', ord: 2 })])
  const { cards, before } = await setNoteSuspended('n-a', true, () => 9)
  expect(cards.map((c) => c.id).sort()).toEqual(['a', 'a2', 'a3'])
  expect(before.every((c) => !c.suspended)).toBe(true)
  for (const id of ['a', 'a2', 'a3']) expect((await db.cards.get(id))!.suspended).toBe(true)
  expect((await db.cards.get('z'))!.suspended).toBe(false)
  await setNoteSuspended('n-a', false)
  expect((await db.cards.get('a3'))!.suspended).toBe(false)
})
