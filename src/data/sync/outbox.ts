import { db as defaultDb, type FcDb, type MediaFile, type OutboxEntry } from '../db'
import { hasMtime, type SyncTable, type SyncTypes } from './schema'

type LocalTable = Exclude<SyncTable, 'media'>

/**
 * Marca linhas como pendentes de envio. Chame dentro de uma transação que inclua d.outbox.
 * bases: mtime de cada linha antes da edição (notes/cards); a base mais antiga pendente é mantida.
 */
export async function enqueue(table: SyncTable, keys: (string | number)[], bases?: (number | undefined)[], d: FcDb = defaultDb): Promise<void> {
  if (!keys.length) return
  const existing = await d.outbox.where('[table+key]').anyOf(keys.map((k) => [table, k])).toArray()
  const prev = new Map(existing.map((e) => [e.key, e.base]))
  if (existing.length) await d.outbox.bulkDelete(existing.map((e) => e.seq!))
  await d.outbox.bulkAdd(keys.map((key, i): OutboxEntry => {
    const base = prev.has(key) ? prev.get(key) : bases?.[i]
    return base === undefined ? { table, key } : { table, key, base }
  }))
}

const listeners = new Set<() => void>()
/** Chamado depois de cada gravação local confirmada (para o envio 2 s depois). */
export function onLocalChange(cb: () => void): () => void {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}
export function notifyLocalChange(): void {
  listeners.forEach((cb) => cb())
}

/** Grava e enfileira dentro de uma transação já aberta (que inclua a tabela e d.outbox). */
export async function putInTx<T extends LocalTable>(table: T, rows: SyncTypes[T][], d: FcDb = defaultDb): Promise<void> {
  const t = d.table(table)
  const keys = rows.map((r) => (r as { id: string | number }).id)
  const bases = hasMtime(table) ? (await t.bulkGet(keys)).map((r) => (r as { mtime?: number } | undefined)?.mtime ?? 0) : undefined
  await t.bulkPut(rows)
  await enqueue(table, keys, bases, d)
}

/** Grava as linhas e as enfileira na mesma transação. */
export async function putAndEnqueue<T extends LocalTable>(table: T, rows: SyncTypes[T][], d: FcDb = defaultDb): Promise<void> {
  await d.transaction('rw', d.table(table), d.outbox, () => putInTx(table, rows, d))
  notifyLocalChange()
}

export async function putMediaAndEnqueue(files: MediaFile[], d: FcDb = defaultDb): Promise<void> {
  await d.transaction('rw', d.media, d.outbox, async () => {
    await d.media.bulkPut(files)
    await enqueue('media', files.map((f) => f.name), undefined, d)
  })
  notifyLocalChange()
}

export const pendingCount = (d: FcDb = defaultDb) => d.outbox.count()
