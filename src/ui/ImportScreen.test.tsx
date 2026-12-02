import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ImportScreen } from './ImportScreen'
import { db, resetDb } from '../data/db'
import { note } from '../test/fixtures'

test('com coleção existente, substituir pede um segundo toque', async () => {
  await resetDb()
  await db.notes.put(note('x'))
  render(<ImportScreen onDone={() => {}} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Substituir coleção' }))
  expect(screen.getByRole('button', { name: 'Confirmar substituição' })).toBeInTheDocument()
  expect(screen.getByLabelText('Arquivo do pacote')).toBeInTheDocument()
})

test('sem coleção, mostra direto a escolha do arquivo', async () => {
  await resetDb()
  render(<ImportScreen onDone={() => {}} />)
  expect(await screen.findByLabelText('Arquivo do pacote')).toBeInTheDocument()
})
