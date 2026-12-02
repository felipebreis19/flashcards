import JSZip from 'jszip'
import { db, resetDb } from './db'
import { importBundle } from './importBundle'
import { card, cfg, decks, note } from '../test/fixtures'

async function makeZip(withJson = true): Promise<Blob> {
  const z = new JSZip()
  if (withJson) z.file('collection.json', JSON.stringify({ version: 1, exportedAt: 0, rolloverHour: 4,
    notetypes: [{ id: 'basic', name: 'Básico', kind: 'basic', fieldNames: ['Frente', 'Verso'], templates: [], css: '' }],
    notes: [note('n-a')], cards: [card('a')], decks, deckConfigs: [cfg], revlog: [] }))
  z.file('media/exame 1%.png', new Uint8Array([1, 2, 3]))
  return z.generateAsync({ type: 'blob' })
}

beforeEach(resetDb)

test('importa contagens e imagens', async () => {
  const r = await importBundle(await makeZip())
  expect(r).toEqual({ cards: 1, notes: 1, media: 1 })
  expect(await db.cards.count()).toBe(1)
  expect(await db.media.get('exame 1%.png')).toBeTruthy()
})

test('zip sem collection.json é rejeitado e mantém os dados antigos', async () => {
  await db.notes.put(note('antiga'))
  await expect(importBundle(await makeZip(false))).rejects.toThrow()
  expect(await db.notes.get('antiga')).toBeTruthy()
})

test('importar de novo substitui a coleção inteira', async () => {
  await db.notes.put(note('antiga'))
  await importBundle(await makeZip())
  expect(await db.notes.get('antiga')).toBeUndefined()
})
