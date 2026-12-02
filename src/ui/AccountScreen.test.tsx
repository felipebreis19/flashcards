import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AccountScreen } from './AccountScreen'
import { fakeAccount } from '../test/fakeAccount'

test('sem login: pede o e-mail e envia o link mágico', async () => {
  const acc = fakeAccount()
  render(<AccountScreen account={acc} />)
  await userEvent.type(screen.getByLabelText('E-mail'), 'felipe@exemplo.com')
  await userEvent.click(screen.getByRole('button', { name: 'Enviar link de acesso' }))
  expect(acc.sent).toEqual(['felipe@exemplo.com'])
  expect(await screen.findByRole('status')).toHaveTextContent('felipe@exemplo.com')
})

test('sessão expirada: avisa, mantém a fila e oferece entrar de novo', () => {
  render(<AccountScreen account={fakeAccount({ state: 'needs-login', pending: 7 })} />)
  expect(screen.getByText(/sessão expirou/i)).toBeInTheDocument()
  expect(screen.getByText(/7 alterações/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Enviar link de acesso' })).toBeInTheDocument()
})

test('logado: mostra o e-mail, sincroniza agora e sai', async () => {
  const acc = fakeAccount({ state: 'synced', lastSyncAt: Date.now() }, 'felipe@exemplo.com')
  render(<AccountScreen account={acc} />)
  expect(screen.getByText(/felipe@exemplo.com/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Sincronizar agora' }))
  expect(acc.synced).toBe(1)
  await userEvent.click(screen.getByRole('button', { name: 'Sair' }))
  expect(acc.signedOut).toBe(1)
})

test('sem configuração da nuvem, explica que só funciona neste aparelho', () => {
  render(<AccountScreen account={{ ...fakeAccount(), configured: false }} />)
  expect(screen.getByText(/só neste aparelho/i)).toBeInTheDocument()
  expect(screen.queryByLabelText('E-mail')).toBeNull()
})
