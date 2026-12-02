import { useState } from 'react'
import type { AccountApi } from '../data/sync/service'
import { useAccount } from './useAccount'
import { syncLabel } from './SyncBadge'

/** Conta e sincronização, dentro de Ajustes. */
export function AccountScreen({ account }: { account: AccountApi }) {
  const { status, email } = useAccount(account)
  const [input, setInput] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  if (!account.configured) {
    return (
      <section className="account">
        <h2>Sincronização</h2>
        <p className="mute">Esta versão funciona só neste aparelho.</p>
      </section>
    )
  }

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    const to = input.trim()
    if (!to) return
    setBusy(true)
    try {
      await account.sendLink(to)
      setMsg(`Link enviado para ${to}. Abra o e-mail neste aparelho e toque no link.`)
    } catch (err) {
      setMsg(`Não deu para enviar o link. ${(err as Error).message}`)
    } finally { setBusy(false) }
  }

  const loggedIn = status.state !== 'signed-out' && status.state !== 'needs-login'
  return (
    <section className="account">
      <h2>Sincronização</h2>
      {loggedIn ? (
        <>
          <p>Conectado como <strong>{email ?? '…'}</strong></p>
          <p className="mute">{syncLabel(status)}</p>
          <div className="seg">
            <button onClick={() => void account.syncNow()}>Sincronizar agora</button>
            <button onClick={() => void account.signOut()}>Sair</button>
          </div>
        </>
      ) : (
        <>
          {status.state === 'needs-login'
            ? <p>Sua sessão expirou. Entre de novo para enviar {status.pending ? `as ${status.pending.toLocaleString('pt-BR')} alterações guardadas neste aparelho` : 'e receber as alterações'}. Nada foi perdido.</p>
            : <p className="mute">Entre uma vez em cada aparelho para sincronizar a coleção entre celular, tablet e computador.</p>}
          <form className="login" onSubmit={send}>
            <label>
              <span>E-mail</span>
              <input type="email" autoComplete="email" value={input} onChange={(e) => setInput(e.target.value)} required />
            </label>
            <button type="submit" disabled={busy}>Enviar link de acesso</button>
          </form>
        </>
      )}
      {msg && <p role="status" className="mute">{msg}</p>}
    </section>
  )
}
