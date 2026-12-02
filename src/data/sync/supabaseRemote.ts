import type { SupabaseClient } from '@supabase/supabase-js'
import { RemoteAuthError, type Remote } from './remote'
import { remoteTable, type Row } from './schema'

const BUCKET = 'media'

function b64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function fromB64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

/** O Storage não aceita acento e vários símbolos: o nome vira base64url dentro da pasta do usuário. */
export const storageKey = (uid: string, name: string) => `${uid}/${b64url(new TextEncoder().encode(name))}`
export const storageName = (key: string) => new TextDecoder().decode(fromB64url(key.slice(key.indexOf('/') + 1)))

interface ErrLike { message?: string; code?: string; status?: number; statusCode?: string | number; name?: string }

function fail(err: ErrLike): never {
  const msg = err.message ?? String(err)
  const status = Number(err.status ?? err.statusCode)
  if (status === 401 || status === 403 && /jwt|token/i.test(msg) || err.code === 'PGRST301' || err.code === 'PGRST303' || /jwt expired|invalid jwt/i.test(msg)) {
    throw new RemoteAuthError(msg)
  }
  if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg)) throw new TypeError(msg)
  throw new Error(msg)
}

export function createSupabaseRemote(client: SupabaseClient): Remote {
  let uid: string | null = null
  const userId = () => {
    if (!uid) throw new RemoteAuthError('sem sessão')
    return uid
  }
  return {
    async session() {
      const { data, error } = await client.auth.getSession()
      if (error) fail(error)
      uid = data.session?.user.id ?? null
      return uid ? { userId: uid } : null
    },
    async push(table, rows) {
      const user_id = userId()
      const { error } = await client.from(remoteTable(table))
        .upsert(rows.map((r) => ({ ...r, user_id, deleted: false })), { onConflict: 'user_id,id', ignoreDuplicates: table === 'revlog' })
      if (error) fail(error)
    },
    async markDeleted(table, ids) {
      const { error } = await client.from(remoteTable(table)).update({ deleted: true }).eq('user_id', userId()).in('id', ids)
      if (error) fail(error)
    },
    async pull(table, after, limit) {
      let q = client.from(remoteTable(table)).select('*').eq('user_id', userId()).order('updated_at', { ascending: true }).limit(limit)
      if (after) q = q.gt('updated_at', after)
      const { data, error } = await q
      if (error) fail(error)
      return (data as Row[]).map((row) => ({ row, updatedAt: String(row.updated_at), deleted: Boolean(row.deleted) }))
    },
    async uploadMedia(name, data, type) {
      const { error } = await client.storage.from(BUCKET).upload(storageKey(userId(), name), new Blob([data], { type }), { upsert: true, contentType: type })
      if (error) fail(error as ErrLike)
    },
    async downloadMedia(name) {
      const { data, error } = await client.storage.from(BUCKET).download(storageKey(userId(), name))
      if (error) fail(error as ErrLike)
      return data!.arrayBuffer()
    },
  }
}
