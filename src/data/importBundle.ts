import JSZip from 'jszip'
import { db } from './db'
import type { Card, Deck, DeckConfig, Note, Notetype, RevlogEntry } from '../core/model'
import type { MediaFile } from './db'
import { enqueue, notifyLocalChange, putInTx } from './sync/outbox'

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
  // Substitui a coleção neste aparelho e enfileira tudo o que veio. Exclusões não são enviadas
  // (revisões e cards feitos em outros aparelhos não podem sumir por causa de um pacote antigo),
  // e o cursor é zerado para a próxima sincronização reler a nuvem e decidir pelo mtime.
  const collection = [db.notetypes, db.notes, db.cards, db.decks, db.deckConfigs, db.revlog, db.media]
  await db.transaction('rw', [...collection, db.outbox, db.meta], async () => {
    const incoming = { notetypes: bundle.notetypes, notes: bundle.notes, cards: bundle.cards, decks: bundle.decks, deckConfigs: bundle.deckConfigs, revlog: bundle.revlog }
    for (const [name, rows] of Object.entries(incoming) as [keyof typeof incoming, { id: string | number }[]][]) {
      const keep = new Set(rows.map((r) => r.id))
      const old = (await db.table(name).toCollection().primaryKeys()) as (string | number)[]
      await putInTx(name, rows as never[])
      const gone = old.filter((k) => !keep.has(k))
      await db.table(name).bulkDelete(gone)
    }
    const keepMedia = new Set(media.map((m) => m.name))
    const oldMedia = (await db.media.toCollection().primaryKeys()) as string[]
    const goneMedia = oldMedia.filter((k) => !keepMedia.has(k))
    await db.media.bulkDelete(goneMedia)
    await db.media.bulkPut(media)
    await enqueue('media', media.map((m) => m.name))
    await db.meta.delete('syncCursor')
    await db.meta.put({ key: 'rolloverHour', value: bundle.rolloverHour })
    await db.meta.put({ key: 'importedAt', value: Date.now() })
  })
  notifyLocalChange()
  onProgress?.(1)
  return { cards: bundle.cards.length, notes: bundle.notes.length, media: media.length }
}
