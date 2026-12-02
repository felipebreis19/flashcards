import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StatsScreen } from './StatsScreen'
import { db, resetDb } from '../data/db'
import { card, cfg, decks, note } from '../test/fixtures'

beforeEach(async () => {
  await resetDb()
  await db.decks.bulkPut(decks)
  await db.deckConfigs.put(cfg)
  await db.notes.bulkPut([note('n-a', ['GO::X']), note('n-b', ['CM::Y']), note('n-c', ['GO::Z'])])
  await db.cards.bulkPut([card('a'), card('b', { state: 'review', ivl: 30, dueDay: 99999 }), card('c', { state: 'relearning' })])
})

test('mostra os quatro números com rótulos', async () => {
  render(<StatsScreen onBack={() => {}} />)
  expect(await screen.findByTestId('cat-new')).toHaveTextContent('Novos1')
  expect(screen.getByTestId('cat-mature')).toHaveTextContent('Dominados1')
  expect(screen.getByTestId('cat-forgotten')).toHaveTextContent('Esquecidos1')
  expect(screen.getByTestId('cat-learning')).toHaveTextContent('Aprendendo0')
})

test('filtro de área muda os números', async () => {
  render(<StatsScreen onBack={() => {}} />)
  await screen.findByTestId('cat-new')
  await userEvent.click(screen.getByRole('button', { name: 'CM' }))
  await waitFor(() => expect(screen.getByTestId('cat-new')).toHaveTextContent('Novos0'))
  expect(screen.getByTestId('cat-mature')).toHaveTextContent('Dominados1')
})

test('sem revisões, avisa em vez de quebrar', async () => {
  render(<StatsScreen onBack={() => {}} />)
  expect(await screen.findByText('Ainda não há revisões nos últimos 30 dias.')).toBeInTheDocument()
})
