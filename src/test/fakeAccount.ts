import type { AccountApi } from '../data/sync/service'
import type { SyncStatus } from '../data/sync/engine'

export function fakeAccount(status: Partial<SyncStatus> = {}, email: string | null = null) {
  let st: SyncStatus = { state: 'signed-out', pending: 0, lastSyncAt: null, ...status }
  const listeners = new Set<() => void>()
  const api = {
    configured: true,
    sent: [] as string[],
    signedOut: 0,
    synced: 0,
    status: () => st,
    email: () => email,
    subscribe: (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb) } },
    sendLink: async (e: string) => { api.sent.push(e) },
    signOut: async () => { api.signedOut++ },
    syncNow: async () => { api.synced++ },
    set(patch: Partial<SyncStatus>) { st = { ...st, ...patch }; listeners.forEach((cb) => cb()) },
  }
  return api satisfies AccountApi & object
}
