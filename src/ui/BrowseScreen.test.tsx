import { render, screen, waitFor, within, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowseScreen } from './BrowseScreen'
import { db, resetDb } from '../data/db'
import { card, cfg, decks, note } from '../test/fixtures'
import type { Notetype } from '../core/model'

const basic: Notetype = { id: 'basic', name: 'Básico', kind: 'basic', fieldNames: ['Frente', 'Verso'], templates: [{ name: 'Cartão 1', front: '', back: '' }], css: '' }

beforeEach(async () => {
  await resetDb()
  await db.decks.bulkPut(decks)
  await db.deckConfigs.put(cfg)
  await db.notetypes.put(basic)
  await db.notes.bulkPut([
    note('n-a', ['CIR::Coloprocto::Diverticulite'], { fields: ['Cite o tratamento da Hinchey III', '<b>Hartmann</b> ou anastomose'] }),
    note('n-b', ['GO::Obstetrícia'], { fields: ['Baby blues', 'autolimitado'] }),
  ])
  await db.cards.bulkPut([card('a', { state: 'review', dueDay: 20649 }), card('b', { deckId: 'cm', newPosition: 1302 })])
})

test('procura sem acento e mostra as colunas', async () => {
  render(<BrowseScreen onBack={() => {}} />)
  await screen.findByText('2 cards')
  await userEvent.type(screen.getByRole('searchbox', { name: 'Procurar cartões' }), 'hártm')
  await screen.findByText('1 card')
  const rows = screen.getAllByRole('row').filter((r) => r.classList.contains('result'))
  expect(rows).toHaveLength(1)
  expect(within(rows[0]).getByText('Cite o tratamento da Hinchey III')).toBeInTheDocument()
  expect(within(rows[0]).getByText('15/07/2026')).toBeInTheDocument()
})

test('filtro pela tag na barra lateral', async () => {
  render(<BrowseScreen onBack={() => {}} />)
  await screen.findByText('2 cards')
  await userEvent.click(screen.getByRole('button', { name: 'GO' }))
  await screen.findByText('1 card')
  expect(screen.getByText('Baby blues')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Tirar filtro GO' }))
  await screen.findByText('2 cards')
})

test('edita o texto, as tags e a bandeira, e grava para sincronizar', async () => {
  render(<BrowseScreen onBack={() => {}} />)
  await userEvent.click(await screen.findByText('Baby blues'))
  const verso = await screen.findByRole('textbox', { name: 'Verso' })
  expect(verso.innerHTML).toBe('autolimitado')
  verso.innerHTML = 'autolimitado, até 2 semanas'
  fireEvent.input(verso)
  fireEvent.blur(verso)
  await waitFor(async () => expect((await db.notes.get('n-b'))!.fields[1]).toBe('autolimitado, até 2 semanas'))
  expect((await db.notes.get('n-b'))!.mtime).toBeGreaterThan(0)

  await userEvent.type(screen.getByRole('combobox', { name: 'Nova tag' }), 'GO::Puerpério{Enter}')
  await waitFor(async () => expect((await db.notes.get('n-b'))!.tags).toEqual(['GO::Obstetrícia', 'GO::Puerpério']), { timeout: 3000 })

  await userEvent.click(screen.getByRole('button', { name: 'Bandeira Laranja' }))
  await waitFor(async () => expect((await db.cards.get('b'))!.flag).toBe(2))
  expect(await db.outbox.where('[table+key]').equals(['cards', 'b']).count()).toBe(1)
})

test('apagar pede um segundo toque', async () => {
  render(<BrowseScreen onBack={() => {}} />)
  await userEvent.click(await screen.findByText('Baby blues'))
  await userEvent.click(screen.getByRole('button', { name: 'Apagar nota' }))
  expect(await db.notes.get('n-b')).toBeDefined()
  await userEvent.click(screen.getByRole('button', { name: 'Toque de novo para apagar' }))
  await waitFor(async () => expect(await db.notes.get('n-b')).toBeUndefined())
  await screen.findByText('1 card')
})

test('prévia mostra frente e verso como no estudo', async () => {
  render(<BrowseScreen onBack={() => {}} />)
  await userEvent.click(await screen.findByText('Cite o tratamento da Hinchey III'))
  await userEvent.click(screen.getByRole('button', { name: 'Prévia' }))
  const dlg = await screen.findByRole('dialog', { name: 'Prévia do cartão' })
  await act(async () => {})
  expect(dlg).not.toHaveTextContent('Hartmann')
  await userEvent.click(within(dlg).getByRole('button', { name: 'Mostrar resposta' }))
  await waitFor(() => expect(dlg).toHaveTextContent('Hartmann'))
})

test('escolher colunas: pergunta e resposta lado a lado, e o app lembra', async () => {
  localStorage.clear()
  const { unmount } = render(<BrowseScreen onBack={() => {}} />)
  await screen.findByText('2 cards')
  await userEvent.click(screen.getByRole('button', { name: 'Colunas' }))
  await userEvent.click(screen.getByRole('checkbox', { name: 'Resposta' }))
  await userEvent.click(screen.getByRole('checkbox', { name: 'Baralho' }))
  expect(screen.getAllByRole('columnheader').map((h) => h.textContent?.replace(/ [▴▾]$/, ''))).toEqual(['Pergunta', 'Resposta', 'Tipo', 'A revisar'])
  expect(screen.getByText('Hartmann ou anastomose')).toBeInTheDocument()
  unmount()
  render(<BrowseScreen onBack={() => {}} />)
  await screen.findByText('2 cards')
  expect(screen.getAllByRole('columnheader')).toHaveLength(4)
  expect(screen.getByRole('columnheader', { name: /Resposta/ })).toBeInTheDocument()
})

test('frente, verso e comentário aparecem; dá para minimizar e o app lembra', async () => {
  localStorage.clear()
  await db.notes.update('n-b', { comment: 'cai muito' })
  const { unmount } = render(<BrowseScreen onBack={() => {}} />)
  await userEvent.click(await screen.findByText('Baby blues'))
  for (const n of ['Frente', 'Verso', 'Comentário']) expect(screen.getByRole('textbox', { name: n })).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Minimizar Comentário' }))
  expect(screen.getByRole('button', { name: 'Mostrar Comentário' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'cai muito' })).toBeInTheDocument()
  unmount()
  render(<BrowseScreen onBack={() => {}} />)
  await userEvent.click(await screen.findByText('Baby blues'))
  expect(await screen.findByRole('button', { name: 'Mostrar Comentário' })).toBeInTheDocument()
})

test('prévia mostra o comentário no verso, com opção de esconder', async () => {
  await db.notes.update('n-b', { comment: 'cai muito' })
  render(<BrowseScreen onBack={() => {}} />)
  await userEvent.click(await screen.findByText('Baby blues'))
  await userEvent.click(screen.getByRole('button', { name: 'Prévia' }))
  const dlg = await screen.findByRole('dialog')
  await userEvent.click(within(dlg).getByRole('button', { name: 'Mostrar resposta' }))
  await waitFor(() => expect(dlg).toHaveTextContent('cai muito'))
  await userEvent.click(within(dlg).getByRole('button', { name: 'Esconder comentário' }))
  expect(dlg).not.toHaveTextContent('cai muito')
})

test('"Procurar em" tira o verso da busca', async () => {
  localStorage.clear()
  render(<BrowseScreen onBack={() => {}} />)
  await screen.findByText('2 cards')
  await userEvent.type(screen.getByRole('searchbox'), 'hartmann')
  await screen.findByText('1 card')
  await userEvent.click(screen.getByRole('button', { name: 'Verso' }))
  await screen.findByText('0 cards')
})

test('cores fixas do tema e as 4 últimas cores do espectro', async () => {
  localStorage.clear()
  const { pushRecentColor, loadRecentColors } = await import('./FieldEditor')
  for (const c of ['#111111', '#222222', '#333333', '#444444', '#222222', '#555555']) pushRecentColor(c)
  expect(loadRecentColors()).toEqual(['#555555', '#222222', '#444444', '#333333'])
  render(<BrowseScreen onBack={() => {}} />)
  await userEvent.click(await screen.findByText('Baby blues'))
  for (const n of ['Terracota', 'Sálvia', 'Ardósia', 'Ocre', 'Ameixa']) expect(screen.getByRole('button', { name: `Cor ${n}` })).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /^Cor recente/ })).toHaveLength(4)
  expect(screen.getByLabelText('Escolher outra cor', { selector: 'input' })).toBeInTheDocument()
})

test('no celular escolho as 2 colunas: trocar Tipo por Resposta', async () => {
  localStorage.clear()
  const w = window as unknown as { matchMedia?: unknown }
  const before = w.matchMedia
  w.matchMedia = (q: string) => ({ matches: q.includes('759'), media: q, addEventListener() {}, removeEventListener() {} })
  try {
    render(<BrowseScreen onBack={() => {}} />)
    await screen.findByText('2 cards')
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent?.replace(/ [▴▾]$/, ''))).toEqual(['Pergunta', 'A revisar'])
    await userEvent.click(screen.getByRole('button', { name: 'Colunas' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Resposta' }))
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent?.replace(/ [▴▾]$/, ''))).toEqual(['Pergunta', 'Resposta'])
    expect(JSON.parse(localStorage.getItem('fc.browseColumns') ?? 'null')).toBeNull()
  } finally { w.matchMedia = before }
})

test('troca de coluna respeita o limite', async () => {
  const { toggleColumn } = await import('./browseColumns')
  expect(toggleColumn(['question', 'due'], 'comment', 2)).toEqual(['question', 'comment'])
  expect(toggleColumn(['question'], 'question', 2)).toEqual(['question'])
  expect(toggleColumn(['question', 'due'], 'answer', 99)).toEqual(['question', 'answer', 'due'])
})

test('link da questão: colar no editor grava e vira coluna', async () => {
  localStorage.clear()
  render(<BrowseScreen onBack={() => {}} />)
  await userEvent.click(await screen.findByText('Baby blues'))
  const input = screen.getByLabelText('Link da questão')
  await userEvent.type(input, 'https://app.medway.com.br/exam/5985844/questions?question=345492')
  fireEvent.blur(input)
  await waitFor(async () => expect((await db.notes.get('n-b'))!.link).toBe('https://app.medway.com.br/exam/5985844/questions?question=345492'))
  expect(screen.getByRole('link', { name: 'Abrir ↗' })).toBeInTheDocument()
})

test('campo Prova grava a tag e a prévia mostra a prova no topo', async () => {
  render(<BrowseScreen onBack={() => {}} />)
  await userEvent.click(await screen.findByText('Baby blues'))
  await userEvent.type(screen.getByRole('combobox', { name: 'Nome da prova' }), 'SUS - SP')
  await userEvent.type(screen.getByRole('textbox', { name: 'Ano da prova' }), '2025{Enter}')
  await waitFor(async () => expect((await db.notes.get('n-b'))!.tags).toEqual(['GO::Obstetrícia', 'Prova::SUS-SP::2025']), { timeout: 3000 })
  // a prova fica no campo próprio, não no meio das outras tags
  expect(screen.queryByRole('button', { name: 'Tirar a tag Prova::SUS-SP::2025' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Tirar a prova SUS-SP 2025' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Prévia' }))
  const dlg = await screen.findByRole('dialog', { name: 'Prévia do cartão' })
  expect(dlg.querySelector('.card-meta .hot')).toHaveTextContent('SUS-SP 2025')
})

test('segunda prova entra como "também cai" e a primeira continua de origem', async () => {
  await db.notes.update('n-b', { tags: ['GO::Obstetrícia', 'Prova::SUS-SP::2025'] })
  render(<BrowseScreen onBack={() => {}} />)
  await userEvent.click(await screen.findByText('Baby blues'))
  await userEvent.type(screen.getByRole('combobox', { name: 'Nome da prova' }), 'FAMEMA-SP')
  await userEvent.type(screen.getByRole('textbox', { name: 'Ano da prova' }), '2026{Enter}')
  await waitFor(async () => expect((await db.notes.get('n-b'))!.tags).toEqual(['GO::Obstetrícia', 'Prova::SUS-SP::2025', 'Prova::FAMEMA-SP::2026']), { timeout: 3000 })
  expect(screen.getByTitle('Prova de origem')).toHaveTextContent('SUS-SP 2025')
  await userEvent.click(screen.getByRole('button', { name: 'Prévia' }))
  const dlg = await screen.findByRole('dialog', { name: 'Prévia do cartão' })
  expect(dlg.querySelector('.prova-origem')).toHaveTextContent('SUS-SP 2025')
  expect(dlg.querySelector('.prova-outras')).toHaveTextContent('também FAMEMA-SP 2026')
})
