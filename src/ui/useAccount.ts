import { useSyncExternalStore } from 'react'
import type { AccountApi } from '../data/sync/service'

export function useAccount(api: AccountApi) {
  const status = useSyncExternalStore(api.subscribe, api.status)
  return { status, email: api.email() }
}
