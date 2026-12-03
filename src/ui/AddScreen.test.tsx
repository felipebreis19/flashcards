import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AddScreen } from './AddScreen'
import { db, resetDb } from '../data/db'
import { cfg, decks, note } from '../test/fixtures'
import type { Notetype } from '../core/model'

const basic: Notetype = { id: 'basic', name: 'Básico+', kind: 'basic', fieldNames: ['Frente', 'Verso'], templates: [{ name: 'Cartão 1', front: '', back: '' }], css: '' }
const cloze: Notetype = { id: 'cloze', name: 'Omissão de Palavras+', kind: 'cloze', fieldNames: ['Texto', 'Verso Extra'], templates: [{ name: 'Omissão', front: '', back: '' }], css: '', extraFieldIndex: 1 }

beforeEach(async () => {
  localStorage.clear()
  await resetDb()
  await db.notetypes.bulkPut([basic, cloze])
  await db.decks.bulkPut(decks)
  await db.deckConfigs.put(cfg)
  await db.notes.bulkPut([note('a', ['GO'], { notetypeId: 'cloze' }), note('b', ['GO'], { notetypeId: 'cloze' }), note('c', ['CM'], { notetypeId: 'basic' })])
})

test('cria card de omissão no baralho escolhido e limpa o formulário', async () => {
  render(<AddScreen onBack={() => {}} />)
  const tipo = await screen.findByRole('combobox', { name: 'Tipo de card' })
  await waitFor(() => expect((tipo as HTMLSelectElement).value).toBe('cloze')) // o mais usado vem primeiro
  expect(screen.queryByRole('option', { name: /Oclusão/ })).toBeNull()
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Baralho' }), 'go')
  const texto = screen.getByRole('textbox', { name: 'Texto' })
  texto.innerHTML = 'O {{c1::baby blues}} dura até {{c2::2 semanas}}'
  fireEvent.input(texto)
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
  expect(await screen.findByText('Card adicionado ✓ (2 cartões)')).toBeInTheDocument()
  const cards = (await db.cards.toArray()).filter((c) => c.deckId === 'go')
  expect(cards).toHaveLength(2)
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Texto' }).innerHTML).toBe(''))
})

test('avisa quando falta a omissão', async () => {
  render(<AddScreen onBack={() => {}} />)
  await screen.findByRole('textbox', { name: 'Texto' })
  const texto = screen.getByRole('textbox', { name: 'Texto' })
  texto.innerHTML = 'sem lacuna'
  fireEvent.input(texto)
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
  expect(await screen.findByText(/Marque pelo menos uma omissão/)).toBeInTheDocument()
  expect(await db.cards.count()).toBe(0)
})

test('cria sub-baralho na hora e já o seleciona', async () => {
  render(<AddScreen onBack={() => {}} />)
  await screen.findByRole('combobox', { name: 'Tipo de card' })
  await userEvent.click(screen.getByRole('button', { name: '+ Novo baralho' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'Nome do baralho' }), '6 Neuro')
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Dentro de' }), 'Cards do Sucesso')
  await userEvent.click(screen.getByRole('button', { name: 'Criar baralho' }))
  await waitFor(async () => expect((await db.decks.toArray()).some((d) => d.name === 'Cards do Sucesso::6 Neuro')).toBe(true))
  const sel = screen.getByRole('combobox', { name: 'Baralho' }) as HTMLSelectElement
  await waitFor(() => expect(sel.selectedOptions[0].textContent).toBe('Cards do Sucesso › 6 Neuro'))
})
