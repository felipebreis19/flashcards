import { render, screen } from '@testing-library/react'
import App from './App'
import { resetDb } from './data/db'

test('sem coleção, sem conta, a tela inicial convida a entrar', async () => {
  await resetDb()
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Entrar na sua conta' })).toBeInTheDocument()
})
