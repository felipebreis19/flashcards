import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { composeQuery, decomposeQuery, FilteredDeckForm } from './FilteredDecks'
import { db, resetDb } from '../data/db'
import { card, decks, note } from '../test/fixtures'
import type { Collection } from '../core/search'

test('escolhas viram busca e voltam iguais ao editar', () => {
  const p = { decks: ['Cards do Sucesso::3 GO'], tags: ['GO::Puerpério', 'CIR'], states: ['due' as const], flags: [1, 7], extras: ['has:link' as const], advanced: '-tag:Arquivo' }
  const q = composeQuery(p)
  expect(q).toBe('deck:"Cards do Sucesso::3 GO" (tag:"GO::Puerpério" or tag:"CIR") is:due (flag:1 or flag:7) has:link -tag:Arquivo')
  expect(decomposeQuery(q)).toEqual(p)
  expect(decomposeQuery('is:importante').advanced).toBe('is:importante')
})

const col = (): Collection => ({
  cards: [card('a', { flag: 1 }), card('b', { flag: 7 }), card('c')],
  notes: new Map([note('n-a', ['GO::Puerpério']), note('n-b', ['CIR::Coloprocto']), note('n-c', ['GO::Puerpério'])].map((n) => [n.id, n])),
  decks: new Map(decks.map((d) => [d.id, d])),
  notetypes: new Map(),
})

test('formulário: escolhe tags na lista e bandeiras nos botões, sem digitar a busca', async () => {
  await resetDb()
  const onSaved = vi.fn()
  render(<FilteredDeckForm col={col()} onSaved={onSaved} onCancel={() => {}} />)
  const tagPicker = screen.getAllByRole('button', { name: 'Escolher' })[1]
  await userEvent.click(tagPicker)
  await userEvent.type(screen.getByRole('textbox', { name: 'Procurar tags' }), 'puerp')
  await userEvent.click(screen.getByRole('checkbox', { name: 'GO › Puerpério' }))
  await userEvent.click(screen.getByRole('button', { name: '★ Importantes' }))
  expect(screen.getByText('1 de 1 cards entram no filtrado.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Criar filtrado' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalled())
  const saved = (await db.filteredDecks.toArray())[0]
  expect(saved).toMatchObject({ name: 'Puerpério · ★ Importantes', query: 'tag:"GO::Puerpério" flag:1' })
})

test('sem nenhuma escolha, pede para escolher algo', async () => {
  render(<FilteredDeckForm col={col()} onSaved={() => {}} onCancel={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Criar filtrado' }))
  expect(screen.getByRole('alert')).toHaveTextContent(/Escolha pelo menos/)
})
