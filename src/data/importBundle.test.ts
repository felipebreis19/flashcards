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

test('importar enfileira a coleção inteira, imagens incluídas', async () => {
  await importBundle(await makeZip())
  const q = (await db.outbox.toArray()).map((e) => `${e.table}:${e.key}`).sort()
  expect(q).toEqual(['cards:a', 'deckConfigs:cfg', 'decks:cm', 'decks:go', 'decks:root', 'media:exame 1%.png', 'notes:n-a', 'notetypes:basic'])
})


test('reimportar zera o cursor (relê a nuvem) e não espalha exclusões para os outros aparelhos', async () => {
  await db.notes.put(note('antiga'))
  await db.revlog.put({ id: 9, cardId: 'x', ease: 3, ivl: 1, lastIvl: 0, ease_factor: 2500, timeMs: 1, kind: 'review' })
  await db.meta.put({ key: 'syncCursor', value: { notes: '2026-12-02T00:00:00Z' } })
  await importBundle(await makeZip())
  expect(await db.meta.get('syncCursor')).toBeUndefined()
  expect(await db.outbox.where('[table+key]').equals(['notes', 'antiga']).count()).toBe(0)
  expect(await db.outbox.where('[table+key]').equals(['revlog', 9]).count()).toBe(0)
})
