import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseRemote } from './supabaseRemote'
import { RemoteAuthError } from './remote'

type Call = [string, ...unknown[]]
function fakeClient(result: { error: unknown; data?: unknown } = { error: null, data: [] }, session: unknown = { user: { id: 'u1' } }) {
  const calls: Call[] = []
  const q: Record<string, unknown> = {}
  for (const m of ['upsert', 'update', 'select', 'eq', 'in', 'order', 'limit', 'gt']) q[m] = (...a: unknown[]) => { calls.push([m, ...a]); return q }
  q.then = (res: (v: unknown) => void) => res(result)
  const client = {
    auth: { getSession: async () => ({ data: { session }, error: null }) },
    from: (t: string) => { calls.push(['from', t]); return q },
  } as unknown as SupabaseClient
  return { client, calls }
}

test('envio inclui dono e deleted=false, com upsert por (user_id, id)', async () => {
  const { client, calls } = fakeClient()
  const r = createSupabaseRemote(client)
  await r.session()
  await r.push('deckConfigs', [{ id: 'cfg' }])
  expect(calls).toContainEqual(['from', 'deck_configs'])
  expect(calls).toContainEqual(['upsert', [{ id: 'cfg', user_id: 'u1', deleted: false }], { onConflict: 'user_id,id', ignoreDuplicates: false }])
})

test('revlog ignora duplicados', async () => {
  const { client, calls } = fakeClient()
  const r = createSupabaseRemote(client)
  await r.session()
  await r.push('revlog', [{ id: 1 }])
  expect(calls.find((c) => c[0] === 'upsert')?.[2]).toEqual({ onConflict: 'user_id,id', ignoreDuplicates: true })
})

test('pull usa cursor exclusivo e devolve updated_at/deleted', async () => {
  const { client, calls } = fakeClient({ error: null, data: [{ id: 'a', updated_at: 't1', deleted: true }] })
  const r = createSupabaseRemote(client)
  await r.session()
  expect(await r.pull('cards', 't0', 10)).toEqual([{ row: { id: 'a', updated_at: 't1', deleted: true }, updatedAt: 't1', deleted: true }])
  expect(calls).toContainEqual(['gt', 'updated_at', 't0'])
})

test('JWT expirado vira RemoteAuthError; falha de rede vira TypeError', async () => {
  const r1 = createSupabaseRemote(fakeClient({ error: { message: 'JWT expired', code: 'PGRST303' } }).client)
  await r1.session()
  await expect(r1.push('notes', [{ id: 'n' }])).rejects.toBeInstanceOf(RemoteAuthError)
  const r2 = createSupabaseRemote(fakeClient({ error: { message: 'TypeError: Failed to fetch' } }).client)
  await r2.session()
  await expect(r2.push('notes', [{ id: 'n' }])).rejects.toBeInstanceOf(TypeError)
})

test('sem sessão, nada é enviado', async () => {
  const { client, calls } = fakeClient(undefined, null)
  const r = createSupabaseRemote(client)
  expect(await r.session()).toBeNull()
  await expect(r.push('notes', [{ id: 'n' }])).rejects.toBeInstanceOf(RemoteAuthError)
  expect(calls).toEqual([])
})
