import JSZip from 'jszip'
import { db } from './db'
import type { Card, Deck, DeckConfig, Note, Notetype, RevlogEntry } from '../core/model'
import type { MediaFile } from './db'

interface Bundle {
  version: number; exportedAt: number; rolloverHour: number
  notetypes: Notetype[]; notes: Note[]; cards: Card[]; decks: Deck[]; deckConfigs: DeckConfig[]; revlog: RevlogEntry[]
}

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' }
export const mimeFor = (name: string) => MIME[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'

function validate(b: Partial<Bundle>): asserts b is Bundle {
  for (const k of ['notetypes', 'notes', 'cards', 'decks', 'deckConfigs', 'revlog'] as const) {
    if (!Array.isArray(b[k])) throw new Error(`Pacote inválido: falta "${k}"`)
  }
}

/** Substitui a coleção inteira pelo conteúdo do pacote. Lê e valida tudo antes de mexer no banco. */
export async function importBundle(file: Blob, onProgress?: (p: number) => void): Promise<{ cards: number; notes: number; media: number }> {
  try { await navigator.storage?.persist?.() } catch { /* sem suporte */ }
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const json = zip.file('collection.json')
  if (!json) throw new Error('Pacote inválido: falta collection.json')
  const bundle = JSON.parse(await json.async('string')) as Partial<Bundle>
  validate(bundle)
  const mediaEntries = Object.values(zip.files).filter((f) => !f.dir && f.name.startsWith('media/'))
  const media: MediaFile[] = []
  for (let i = 0; i < mediaEntries.length; i++) {
    const f = mediaEntries[i]
    const name = f.name.slice('media/'.length)
    media.push({ name, data: await f.async('arraybuffer'), type: mimeFor(name) })
    onProgress?.((i + 1) / (mediaEntries.length + 1))
  }
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
    await db.notetypes.bulkPut(bundle.notetypes)
    await db.notes.bulkPut(bundle.notes)
    await db.cards.bulkPut(bundle.cards)
    await db.decks.bulkPut(bundle.decks)
    await db.deckConfigs.bulkPut(bundle.deckConfigs)
    await db.revlog.bulkPut(bundle.revlog)
    await db.media.bulkPut(media)
    await db.meta.put({ key: 'rolloverHour', value: bundle.rolloverHour })
    await db.meta.put({ key: 'importedAt', value: Date.now() })
  })
  onProgress?.(1)
  return { cards: bundle.cards.length, notes: bundle.notes.length, media: media.length }
}
