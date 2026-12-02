import type { Remote, RemoteRow } from '../data/sync/remote'
import { RemoteAuthError } from '../data/sync/remote'
import type { Row, SyncTable } from '../data/sync/schema'

/** Servidor falso com as mesmas regras do Supabase: LWW por mtime com histórico, revlog só cresce. */
export class MemoryRemote implements Remote {
  tables = new Map<SyncTable, Map<string, RemoteRow>>()
  files = new Map<string, ArrayBuffer>()
  signedIn = true
  /** quantos lotes de push ainda vão funcionar antes de a "rede cair" (null = sempre funciona) */
  pushesBeforeFailure: number | null = null
  private tick = 0

  private t(table: SyncTable) {
    let m = this.tables.get(table)
    if (!m) this.tables.set(table, (m = new Map()))
    return m
  }
  private stamp() { return new Date(Date.UTC(2026, 11, 2) + ++this.tick).toISOString() }
  private guard() { if (!this.signedIn) throw new RemoteAuthError('sem sessão') }

  rows(table: SyncTable) { return [...this.t(table).values()].filter((r) => !r.deleted).map((r) => r.row) }

  async session() { return this.signedIn ? { userId: 'u1' } : null }

  async push(table: SyncTable, rows: Row[]) {
    this.guard()
    if (this.pushesBeforeFailure !== null) {
      if (this.pushesBeforeFailure <= 0) throw new TypeError('Failed to fetch')
      this.pushesBeforeFailure--
    }
    const m = this.t(table)
    for (const row of rows) {
      const id = String(row.id)
      const old = m.get(id)
      if (old && table === 'revlog') continue
      if (old && (table === 'notes' || table === 'cards') && Number(row.mtime ?? 0) < Number(old.row.mtime ?? 0)) {
        const hid = `srv-${this.tick}`
        this.t('noteHistory').set(hid, { row: { id: hid, kind: table === 'notes' ? 'note' : 'card', key: id, data: { ...row }, saved_at: 0 }, updatedAt: this.stamp(), deleted: false })
        continue
      }
      m.set(id, { row: { ...row }, updatedAt: this.stamp(), deleted: false })
    }
  }

  async markDeleted(table: SyncTable, ids: (string | number)[]) {
    this.guard()
    const m = this.t(table)
    for (const id of ids) {
      const old = m.get(String(id))
      if (old) m.set(String(id), { ...old, updatedAt: this.stamp(), deleted: true })
    }
  }

  async pull(table: SyncTable, after: string | null, limit: number) {
    this.guard()
    return [...this.t(table).values()]
      .filter((r) => after === null || r.updatedAt > after)
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
      .slice(0, limit)
      .map((r) => ({ ...r, row: { ...r.row } }))
  }

  async uploadMedia(name: string, data: ArrayBuffer) { this.guard(); this.files.set(name, data.slice(0)) }
  async downloadMedia(name: string) {
    this.guard()
    const f = this.files.get(name)
    if (!f) throw new Error('arquivo não encontrado: ' + name)
    return f.slice(0)
  }
}
