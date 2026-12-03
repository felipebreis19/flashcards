import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HomeScreen } from './HomeScreen'
import { db, resetDb } from '../data/db'
import { card, cfg, decks, note } from '../test/fixtures'

beforeEach(async () => {
  await resetDb()
  await db.decks.bulkPut(decks)
  await db.deckConfigs.put(cfg)
  await db.notes.put(note('n-a', ['GO::Obstetrícia::Puerpério']))
  await db.cards.put(card('a'))
})

test('mostra as abas e estuda uma tag ao tocar', async () => {
  const onStudy = vi.fn()
  render(<HomeScreen onStudy={onStudy} onSettings={() => {}} />)
  expect(await screen.findByRole('tab', { name: 'Baralhos' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: 'Tags' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Estudar GO' }))
  expect(onStudy).toHaveBeenCalledWith({ kind: 'tag', tag: 'GO' })
})

test('baralho mostra contagem de novos', async () => {
  render(<HomeScreen onStudy={() => {}} onSettings={() => {}} />)
  const row = await screen.findByRole('button', { name: 'Estudar 3 GO' })
  expect(row.closest('li')).toHaveTextContent('1')
})

test('sem coleção: conectado convida a importar do Anki; sem conta, a entrar; sincronizando, avisa', async () => {
  await resetDb()
  const onSettings = vi.fn()
  const { rerender } = render(<HomeScreen onStudy={() => {}} onSettings={onSettings} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Importar do Anki' }))
  expect(onSettings).toHaveBeenCalled()
  rerender(<HomeScreen onStudy={() => {}} onSettings={onSettings} account="signed-out" />)
  expect(await screen.findByRole('button', { name: 'Entrar na sua conta' })).toBeInTheDocument()
  rerender(<HomeScreen onStudy={() => {}} onSettings={onSettings} account="syncing" />)
  expect(await screen.findByText('Baixando sua coleção…')).toBeInTheDocument()
})

test('recarrega a coleção quando chegam dados de outro aparelho', async () => {
  await resetDb()
  const { rerender } = render(<HomeScreen onStudy={() => {}} onSettings={() => {}} version={0} />)
  expect(await screen.findByRole('button', { name: 'Importar do Anki' })).toBeInTheDocument()
  await db.decks.bulkPut(decks); await db.deckConfigs.put(cfg)
  await db.notes.put(note('n-a')); await db.cards.put(card('a'))
  rerender(<HomeScreen onStudy={() => {}} onSettings={() => {}} version={1} />)
  expect(await screen.findByRole('tab', { name: 'Baralhos' })).toBeInTheDocument()
})

test('mostra o indicador de sincronização no topo', async () => {
  render(<HomeScreen onStudy={() => {}} onSettings={() => {}} badge={<span>offline</span>} />)
  expect(await screen.findByText('offline')).toBeInTheDocument()
})

test('novo baralho pela tela inicial', async () => {
  await resetDb()
  await db.decks.bulkPut(decks); await db.deckConfigs.put(cfg)
  await db.notes.put(note('n-a')); await db.cards.put(card('a'))
  render(<HomeScreen onStudy={() => {}} onSettings={() => {}} onAdd={() => {}} />)
  await userEvent.click(await screen.findByRole('button', { name: '＋ Novo baralho' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'Nome do baralho' }), 'Neuro')
  await userEvent.click(screen.getByRole('button', { name: 'Criar baralho' }))
  expect(await screen.findByRole('button', { name: 'Estudar Neuro' })).toBeInTheDocument()
})
