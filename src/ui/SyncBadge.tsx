import type { SyncStatus } from '../data/sync/engine'
import type { AccountApi } from '../data/sync/service'
import { useAccount } from './useAccount'

const fmt = (n: number) => n.toLocaleString('pt-BR')
const queue = (n: number) => `${fmt(n)} ${n === 1 ? 'alteração' : 'alterações'} na fila`

export function syncLabel(s: SyncStatus, now = Date.now()): string {
  switch (s.state) {
    case 'syncing':
      return s.progress && s.progress.total > 0 ? `enviando ${fmt(s.progress.done)} de ${fmt(s.progress.total)}` : 'sincronizando…'
    case 'synced': {
      const min = s.lastSyncAt ? Math.floor((now - s.lastSyncAt) / 60_000) : 0
      return min < 1 ? 'sincronizado agora' : min < 60 ? `sincronizado há ${min} min` : `sincronizado há ${Math.floor(min / 60)} h`
    }
    case 'offline': return s.pending ? `offline — ${queue(s.pending)}` : 'offline'
    case 'error': return s.pending ? `erro ao sincronizar — ${queue(s.pending)}` : 'erro ao sincronizar'
    case 'needs-login': return s.pending ? `sessão expirada — ${queue(s.pending)}` : 'sessão expirada'
    default: return ''
  }
}

/** Indicador discreto no topo do início. Some quando não há login (o app funciona só no aparelho). */
export function SyncBadge({ account, onLogin }: { account: AccountApi; onLogin: () => void }) {
  const { status } = useAccount(account)
  if (!account.configured || status.state === 'signed-out') return null
  return (
    <div className={`sync-badge sync-${status.state}`} aria-live="polite">
      <span className="dot" aria-hidden="true" />
      <span>{syncLabel(status)}</span>
      {status.state === 'needs-login' && <button onClick={onLogin}>Entrar de novo</button>}
    </div>
  )
}
