import type { Row, SyncTable } from './schema'

export interface RemoteRow { row: Row; updatedAt: string; deleted: boolean }

/** Sessão inexistente ou expirada: o app segue offline e pede login de novo. */
export class RemoteAuthError extends Error {}

/** O que o motor de sincronização precisa da nuvem. Linhas em snake_case (ver schema.ts). */
export interface Remote {
  /** Usuário logado, ou null sem sessão válida. */
  session(): Promise<{ userId: string } | null>
  /** Upsert por id. Em revlog, ids repetidos são ignorados. Só resolve depois que o servidor confirmou. */
  push(table: SyncTable, rows: Row[]): Promise<void>
  markDeleted(table: SyncTable, ids: (string | number)[]): Promise<void>
  /** Linhas com updated_at > after (todas, se null), em ordem crescente de updated_at, no máximo `limit`. */
  pull(table: SyncTable, after: string | null, limit: number): Promise<RemoteRow[]>
  uploadMedia(name: string, data: ArrayBuffer, type: string): Promise<void>
  downloadMedia(name: string): Promise<ArrayBuffer>
}
