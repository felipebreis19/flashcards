import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SyncBadge, syncLabel } from './SyncBadge'
import { fakeAccount } from '../test/fakeAccount'

const now = Date.UTC(2026, 11, 2, 15)

test('textos do indicador', () => {
  expect(syncLabel({ state: 'synced', pending: 0, lastSyncAt: now - 10_000 }, now)).toBe('sincronizado agora')
  expect(syncLabel({ state: 'synced', pending: 0, lastSyncAt: now - 5 * 60_000 }, now)).toBe('sincronizado há 5 min')
  expect(syncLabel({ state: 'offline', pending: 12, lastSyncAt: null }, now)).toBe('offline — 12 alterações na fila')
  expect(syncLabel({ state: 'offline', pending: 1, lastSyncAt: null }, now)).toBe('offline — 1 alteração na fila')
  expect(syncLabel({ state: 'offline', pending: 0, lastSyncAt: null }, now)).toBe('offline')
  expect(syncLabel({ state: 'syncing', pending: 3, lastSyncAt: null, progress: { done: 1500, total: 30000 } }, now)).toBe('enviando 1.500 de 30.000')
  expect(syncLabel({ state: 'error', pending: 2, lastSyncAt: null }, now)).toBe('erro ao sincronizar — 2 alterações na fila')
})

test('sem login o indicador não aparece', () => {
  const { container } = render(<SyncBadge account={fakeAccount()} onLogin={() => {}} />)
  expect(container).toBeEmptyDOMElement()
})

test('sessão expirada: mostra a fila e "Entrar de novo"', async () => {
  const onLogin = vi.fn()
  render(<SyncBadge account={fakeAccount({ state: 'needs-login', pending: 12 })} onLogin={onLogin} />)
  expect(screen.getByText(/12 alterações na fila/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Entrar de novo' }))
  expect(onLogin).toHaveBeenCalled()
})

test('atualiza quando o status muda', () => {
  const acc = fakeAccount({ state: 'syncing' })
  render(<SyncBadge account={acc} onLogin={() => {}} />)
  act(() => acc.set({ state: 'offline', pending: 2 }))
  expect(screen.getByText('offline — 2 alterações na fila')).toBeInTheDocument()
})
