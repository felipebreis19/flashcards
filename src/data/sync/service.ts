import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { db } from '../db'
import { createSyncEngine, type SyncStatus } from './engine'
import { createSupabaseRemote } from './supabaseRemote'
import { startAutoSync } from './autoSync'

/** O que as telas precisam saber e fazer sobre a conta e a sincronização. */
export interface AccountApi {
  /** false quando o build não tem URL/chave do Supabase: o app funciona só no aparelho */
  configured: boolean
  status(): SyncStatus
  email(): string | null
  subscribe(cb: () => void): () => void
  sendLink(email: string): Promise<void>
  signOut(): Promise<void>
  syncNow(): Promise<unknown>
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

const client: SupabaseClient | null = url && key
  // implicit: o link funciona mesmo se for aberto em outro navegador do aparelho
  ? createClient(url, key, { auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null
const engine = client ? createSyncEngine({ db, remote: createSupabaseRemote(client) }) : null

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((cb) => cb())
let currentEmail: string | null = null
const idle: SyncStatus = { state: 'signed-out', pending: 0, lastSyncAt: null }

engine?.subscribe(notify)
client?.auth.onAuthStateChange((event, session) => {
  currentEmail = session?.user.email ?? null
  notify()
  if (event === 'SIGNED_IN') setTimeout(() => void engine?.sync(), 0)
})

export const account: AccountApi = {
  configured: Boolean(client),
  status: () => engine?.status ?? idle,
  email: () => currentEmail,
  subscribe(cb) { listeners.add(cb); return () => { listeners.delete(cb) } },
  async sendLink(email) {
    if (!client) throw new Error('Sincronização indisponível')
    const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + import.meta.env.BASE_URL } })
    if (error) throw error
  },
  async signOut() {
    // local: sai só deste aparelho; a coleção e a fila continuam aqui
    await client?.auth.signOut({ scope: 'local' })
    currentEmail = null
    await engine?.sync()
    notify()
  },
  syncNow: async () => engine?.sync(),
}

/** Liga a sincronização automática do app (sem efeito se a nuvem não estiver configurada). */
export function startSync(): () => void {
  return engine ? startAutoSync(engine) : () => {}
}
