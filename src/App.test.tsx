import { render, screen } from '@testing-library/react'
import App from './App'
import { resetDb } from './data/db'

test('sem coleção, a tela inicial convida a importar', async () => {
  await resetDb()
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Importar coleção' })).toBeInTheDocument()
})
