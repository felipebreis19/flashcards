import type { FcDb, OutboxEntry } from '../db'
import { fromRow, hasMtime, SYNC_TABLES, toRow, type HistoryEntry, type Row, type SyncTable } from './schema'
import { RemoteAuthError, type Remote, type RemoteRow } from './remote'

export type SyncState = 'signed-out' | 'needs-login' | 'offline' | 'syncing' | 'synced' | 'error'
export interface SyncStatus {
  state: SyncState
  /** alterações deste aparelho que ainda não subiram */
  pending: number
  lastSyncAt: number | null
  /** envio em andamento (linhas enviadas / total) */
  progress?: { done: number; total: number }
  message?: string
  /** linhas que chegaram de outros aparelhos na última sincronização (para recarregar as telas) */
  received?: number
}
export interface SyncEngine {
  readonly status: SyncStatus
  sync(): Promise<SyncStatus>
  subscribe(cb: (s: SyncStatus) => void): () => void
}

interface Options { db: FcDb; remote: Remote; clock?: () => number; batchSize?: number; pageSize?: number }

const CURSOR = 'syncCursor', USER = 'syncUserId', LAST = 'lastSyncAt', MISSING = 'mediaMissing'
/** releitura de segurança: linhas gravadas por transações que terminaram fora de ordem */
const OVERLAP_MS = 30_000

const isNetworkError = (e: unknown) => e instanceof TypeError || (typeof navigator !== 'undefined' && navigator.onLine === false)

export function createSyncEngine({ db, remote, clock = Date.now, batchSize = 500, pageSize = 1000 }: Options): SyncEngine {
  const listeners = new Set<(s: SyncStatus) => void>()
  let status: SyncStatus = { state: 'signed-out', pending: 0, lastSyncAt: null }
  let running: Promise<SyncStatus> | null = null
  let again = false

  const emit = (patch: Partial<SyncStatus>) => {
    status = { ...status, ...patch }
    listeners.forEach((cb) => cb(status))
  }
  const localTable = (t: SyncTable) => db.table(t)
  let received = 0
  const same = (t: SyncTable, a: unknown, b: unknown) => JSON.stringify(toRow(t, a as never)) === JSON.stringify(toRow(t, b as never))
  /** grava a versão da nuvem e conta se mudou algo de fato (releituras e ecos não contam) */
  async function accept(t: SyncTable, obj: unknown, local: unknown) {
    if (local !== undefined && same(t, local, obj)) return
    await localTable(t).put(obj)
    received++
  }

  async function saveLoser(t: 'notes' | 'cards', key: string, loser: Row) {
    const h: HistoryEntry = { id: `${t}:${key}:${loser.mtime ?? 0}`, kind: t === 'notes' ? 'note' : 'card', key, data: loser, savedAt: clock() }
    await db.noteHistory.put(h)
    await db.outbox.where('[table+key]').equals(['noteHistory', h.id]).delete()
    await db.outbox.add({ table: 'noteHistory', key: h.id })
  }

  async function applyPage(t: SyncTable, page: RemoteRow[]) {
    if (t === 'media') {
      for (const r of page) {
        const name = String(r.row.id)
        const has = await db.media.get(name)
        if (r.deleted) { if (has) { await db.media.delete(name); received++ } continue }
        if (!has) await fetchMedia(name, String(r.row.type ?? 'application/octet-stream'))
      }
      return
    }
    const table = localTable(t)
    await db.transaction('rw', table, db.outbox, db.noteHistory, async () => {
      const pending = new Map((await db.outbox.where('table').equals(t).toArray()).map((e) => [e.key, e]))
      for (const r of page) {
        const obj = fromRow(t, r.row) as { id: string | number; mtime?: number }
        const key = obj.id
        if (r.deleted) {
          if (await table.get(key)) received++
          await table.delete(key)
          await db.outbox.where('[table+key]').equals([t, key]).delete()
          continue
        }
        if (!hasMtime(t)) {
          if (!pending.has(key)) await accept(t, obj, await table.get(key))
          continue
        }
        const local = (await table.get(key)) as { mtime: number } | undefined
        const rm = obj.mtime ?? 0
        if (!local) { await accept(t, obj, undefined); continue }
        if (pending.has(key)) {
          if (rm > local.mtime) {
            await saveLoser(t, String(key), toRow(t, local as never))
            await accept(t, obj, local)
            await db.outbox.where('[table+key]').equals([t, key]).delete()
          } else if (rm < local.mtime && rm > (pending.get(key)!.base ?? -Infinity)) {
            // a nuvem mudou depois da versão em que esta edição se baseou: conflito de verdade
            await saveLoser(t, String(key), r.row)
          }
        } else if (rm >= local.mtime) {
          await accept(t, obj, local)
        }
      }
    })
  }

  /** Baixa uma imagem; se falhar, anota para tentar de novo e segue (uma imagem quebrada não trava nada). */
  async function fetchMedia(name: string, type: string) {
    const missing = ((await db.meta.get(MISSING))?.value ?? {}) as Record<string, string>
    try {
      const data = await remote.downloadMedia(name)
      await db.media.put({ name, data, type })
      received++
      if (name in missing) { delete missing[name]; await db.meta.put({ key: MISSING, value: missing }) }
    } catch (e) {
      if (e instanceof RemoteAuthError) throw e
      missing[name] = type
      await db.meta.put({ key: MISSING, value: missing })
    }
  }

  async function retryMissingMedia() {
    const missing = ((await db.meta.get(MISSING))?.value ?? {}) as Record<string, string>
    for (const [name, type] of Object.entries(missing)) {
      if (await db.media.get(name)) continue
      await fetchMedia(name, type)
    }
  }

  async function pullAll() {
    const cursors = ((await db.meta.get(CURSOR))?.value ?? {}) as Record<string, string>
    for (const t of SYNC_TABLES) {
      let since: string | null = cursors[t] ? new Date(Date.parse(cursors[t]) - OVERLAP_MS).toISOString() : null
      let max = cursors[t] ?? null
      for (;;) {
        const page = await remote.pull(t, since, pageSize)
        if (!page.length) break
        await applyPage(t, page)
        const last = page[page.length - 1].updatedAt
        if (!max || last > max) {
          // salva a cada página: uma queda no meio do download não recomeça do zero
          max = last
          cursors[t] = max
          await db.meta.put({ key: CURSOR, value: { ...cursors } })
        }
        if (page.length < pageSize) break
        since = last
      }
      // avisa as telas assim que cada tabela chega: os baralhos aparecem antes de as imagens terminarem
      if (t !== 'media' && received) emit({ received })
    }
    await retryMissingMedia()
  }

  async function pushAll() {
    const entries = await db.outbox.toArray()
    if (!entries.length) return
    const total = entries.length
    let done = 0
    emit({ progress: { done, total } })
    for (const t of SYNC_TABLES) {
      const mine = entries.filter((e) => e.table === t)
      for (let i = 0; i < mine.length; i += t === 'media' ? 1 : batchSize) {
        const chunk: OutboxEntry[] = mine.slice(i, i + (t === 'media' ? 1 : batchSize))
        const keys = chunk.map((e) => e.key)
        if (t === 'media') {
          const f = await db.media.get(String(keys[0]))
          if (f) {
            await remote.uploadMedia(f.name, f.data, f.type)
            await remote.push('media', [{ id: f.name, type: f.type, size: f.data.byteLength }])
          } else {
            await remote.markDeleted('media', keys)
          }
        } else {
          const rows = await localTable(t).bulkGet(keys)
          const present = rows.filter(Boolean).map((r) => toRow(t, r as never))
          const gone = keys.filter((_, j) => !rows[j])
          if (present.length) await remote.push(t, present)
          if (gone.length) await remote.markDeleted(t, gone)
        }
        // só sai da fila o que o servidor confirmou (e não foi alterado de novo nesse meio-tempo)
        await db.outbox.bulkDelete(chunk.map((e) => e.seq!))
        done += chunk.length
        emit({ progress: { done, total } })
      }
    }
  }

  async function run(): Promise<SyncStatus> {
    const lastSyncAt = (await db.meta.get(LAST))?.value as number | undefined
    emit({ pending: await db.outbox.count(), lastSyncAt: lastSyncAt ?? status.lastSyncAt, progress: undefined, message: undefined, received: 0 })
    let session: { userId: string } | null
    try {
      session = await remote.session()
    } catch (e) {
      emit({ state: isNetworkError(e) ? 'offline' : 'error', message: String(e) })
      return status
    }
    if (!session) {
      const known = await db.meta.get(USER)
      emit({ state: known ? 'needs-login' : 'signed-out' })
      return status
    }
    await db.meta.put({ key: USER, value: session.userId })
    emit({ state: 'syncing' })
    received = 0
    const classify = (e: unknown): SyncState => (e instanceof RemoteAuthError ? 'needs-login' : isNetworkError(e) ? 'offline' : 'error')
    try {
      // um erro ao baixar não pode travar o envio: o servidor resolve conflitos sozinho (trigger)
      let pullError: unknown = null
      try { await pullAll() } catch (e) {
        if (e instanceof RemoteAuthError || isNetworkError(e)) throw e
        pullError = e
      }
      await pushAll()
      if (pullError) throw pullError
      const now = clock()
      await db.meta.put({ key: LAST, value: now })
      emit({ state: 'synced', lastSyncAt: now, pending: await db.outbox.count(), progress: undefined, received })
    } catch (e) {
      emit({ state: classify(e), pending: await db.outbox.count(), progress: undefined, received, message: e instanceof Error ? e.message : String(e) })
    }
    return status
  }

  return {
    get status() { return status },
    subscribe(cb) { listeners.add(cb); return () => { listeners.delete(cb) } },
    sync() {
      if (running) { again = true; return running }
      running = (async () => {
        let s = await run()
        while (again) { again = false; s = await run() }
        return s
      })().finally(() => { running = null })
      return running
    },
  }
}
