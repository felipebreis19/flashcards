import JSZip from 'jszip'
import { db, resetDb } from '../db'
import { importBundle } from '../importBundle'
import { createSyncEngine } from './engine'
import { MemoryRemote } from '../../test/memoryRemote'
import { card, cfg, decks, note } from '../../test/fixtures'
import type { RevlogEntry } from '../../core/model'

async function bigBundle(nCards: number): Promise<Blob> {
  const z = new JSZip()
  const notes = Array.from({ length: nCards }, (_, i) => note('n-c' + i))
  const cards = Array.from({ length: nCards }, (_, i) => card('c' + i))
  const revlog: RevlogEntry[] = Array.from({ length: nCards }, (_, i) => ({ id: 1_700_000_000_000 + i, cardId: 'c' + i, ease: 3, ivl: 1, lastIvl: 0, ease_factor: 2500, timeMs: 1000, kind: 'learn' }))
  z.file('collection.json', JSON.stringify({ version: 1, exportedAt: 0, rolloverHour: 4,
    notetypes: [{ id: 'basic', name: 'Básico', kind: 'basic', fieldNames: ['Frente', 'Verso'], templates: [], css: '' }], notes, cards, decks, deckConfigs: [cfg], revlog }))
  z.file('media/útero 1.png', new Uint8Array([9, 8, 7]))
  z.file('media/b.jpg', new Uint8Array([1]))
  return z.generateAsync({ type: 'blob' })
}

beforeEach(resetDb)

test('primeira sincronização de uma coleção importada sobe tudo em lotes de até 500, com progresso e imagens', async () => {
  await importBundle(await bigBundle(1200))
  const remote = new MemoryRemote()
  const sizes: number[] = []
  const push = remote.push.bind(remote)
  remote.push = async (t, rows) => { if (t !== 'media') sizes.push(rows.length); return push(t, rows) }
  const e = createSyncEngine({ db, remote })
  const progress: number[] = []
  e.subscribe((s) => { if (s.progress) progress.push(s.progress.done) })

  const st = await e.sync()

  expect(st).toMatchObject({ state: 'synced', pending: 0 })
  expect(remote.rows('cards')).toHaveLength(1200)
  expect(remote.rows('notes')).toHaveLength(1200)
  expect(remote.rows('revlog')).toHaveLength(1200)
  expect(remote.rows('media').map((m) => m.id).sort()).toEqual(['b.jpg', 'útero 1.png'])
  expect(new Uint8Array(remote.files.get('útero 1.png')!)).toEqual(new Uint8Array([9, 8, 7]))
  expect(Math.max(...sizes)).toBe(500)
  expect(progress[0]).toBe(0)
  expect(progress.at(-1)).toBe(3600 + 1 + 3 + 1 + 2)
  expect(progress).toEqual([...progress].sort((a, b) => a - b))
})
