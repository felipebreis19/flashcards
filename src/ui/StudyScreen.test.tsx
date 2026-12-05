import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StudyScreen } from './StudyScreen'
import { db, resetDb } from '../data/db'
import { saveSettings } from './settings'
import { card, cfg, decks, note } from '../test/fixtures'

const scope = { kind: 'deck' as const, deckName: 'Cards do Sucesso::3 GO' }
const SUB = 'O {{s::*baby blues/depressão pós-parto}} é autolimitado{{s::*/a}}.'

beforeEach(async () => {
  await resetDb()
  saveSettings({ colorMode: 'light', counterMode: 'numbers', showProgressBar: true, gradeButtons: 2, alwaysShowComment: false, alwaysShowLink: false })
  await db.decks.bulkPut(decks)
  await db.deckConfigs.put(cfg)
  await db.notetypes.bulkPut([
    { id: 'sub', name: 'Substituição', kind: 'substitution', fieldNames: ['Texto', 'Verso Extra'], templates: [], css: '', extraFieldIndex: 1 },
    { id: 'basic', name: 'Básico', kind: 'basic', fieldNames: ['Frente', 'Verso'], templates: [], css: '' },
  ])
  await db.notes.bulkPut([
    note('n-1', ['GO::Obstetrícia::Puerpério', 'Claude'], { notetypeId: 'sub', fields: [SUB, ''], claudeSeal: true }),
    note('n-2', [], { fields: ['Pergunta dois', 'Resposta dois'] }),
    note('n-3', [], { fields: ['Pergunta três', 'Resposta três'] }),
  ])
  await db.cards.bulkPut([card('1', { newPosition: 1 }), card('2', { newPosition: 2 }), card('3', { newPosition: 3 })])
})

test('ao mostrar a resposta, a frase certa ocupa o lugar da errada', async () => {
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  expect(await screen.findByText(/depressão pós-parto/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Mostrar resposta' }))
  expect(await screen.findByText('baby blues')).toHaveClass('fc-resolved')
  expect(screen.queryByText(/depressão pós-parto/)).toBeNull()
})

test('pílula mostra o assunto da tag da Medway', async () => {
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  expect(await screen.findByText('Obstetrícia · Puerpério')).toBeInTheDocument()
})

test('modo "faltam" mostra o total restante', async () => {
  saveSettings({ colorMode: 'light', counterMode: 'remaining', showProgressBar: true, gradeButtons: 2, alwaysShowComment: false, alwaysShowLink: false })
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  expect(await screen.findByText('faltam 3')).toBeInTheDocument()
})

test('barra some quando desligada', async () => {
  saveSettings({ colorMode: 'light', counterMode: 'numbers', showProgressBar: false, gradeButtons: 2, alwaysShowComment: false, alwaysShowLink: false })
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  await screen.findByText(/depressão pós-parto/)
  expect(screen.queryByTestId('progress')).toBeNull()
})

test('robô aparece só em card do Claude', async () => {
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  expect(await screen.findByLabelText('Card criado pelo Claude')).toBeInTheDocument()
  await userEvent.keyboard(' ')
  await userEvent.keyboard('3')
  await screen.findByText('Pergunta dois')
  expect(screen.queryByLabelText('Card criado pelo Claude')).toBeNull()
})

test('tecla 3 responde Bom e avança', async () => {
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  await screen.findByText(/depressão pós-parto/)
  await userEvent.keyboard(' ')
  await userEvent.keyboard('3')
  expect(await screen.findByText('Pergunta dois')).toBeInTheDocument()
  await waitFor(async () => expect(await db.revlog.count()).toBe(1))
})

test('comentário fica recolhido no verso', async () => {
  await db.notes.update('n-1', { comment: 'Até 2 semanas.' })
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Mostrar resposta' }))
  const toggle = await screen.findByRole('button', { name: 'Comentário' })
  expect(screen.queryByText('Até 2 semanas.')).toBeNull()
  await userEvent.click(toggle)
  expect(screen.getByText('Até 2 semanas.')).toBeInTheDocument()
})

test('imagem dentro do comentário aparece no estudo', async () => {
  await db.media.put({ name: 'tabela.png', data: new Uint8Array([1]).buffer, type: 'image/png' })
  await db.notes.update('n-1', { comment: 'Resumo <img src="tabela.png" alt="tabela do resumo">' })
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Mostrar resposta' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Comentário' }))
  const img = await screen.findByAltText('tabela do resumo')
  expect(img.getAttribute('src')).toMatch(/^blob:/)
})

test('modo de 2 botões mostra só Errei e Acertei, e a tecla 2 acerta', async () => {
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Mostrar resposta' }))
  await screen.findByRole('button', { name: 'Acertei' })
  expect(screen.getByRole('button', { name: 'Errei' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Difícil' })).toBeNull()
  await userEvent.keyboard('2')
  await waitFor(async () => expect((await db.revlog.toArray())[0]?.ease).toBe(3))
})

test('modo de 4 botões mostra os quatro', async () => {
  saveSettings({ colorMode: 'light', counterMode: 'numbers', showProgressBar: true, gradeButtons: 4, alwaysShowComment: false, alwaysShowLink: false })
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Mostrar resposta' }))
  for (const name of ['De novo', 'Difícil', 'Bom', 'Fácil']) expect(await screen.findByRole('button', { name })).toBeInTheDocument()
})

describe('ações rápidas no estudo', () => {
  test('estrela marca como importante (bandeira vermelha) e mostra no card', async () => {
    render(<StudyScreen scope={scope} onExit={() => {}} />)
    await screen.findByText(/depressão pós-parto/)
    await userEvent.click(screen.getByRole('button', { name: 'Marcar como importante' }))
    await waitFor(async () => expect((await db.cards.get('1'))!.flag).toBe(1))
    expect(await screen.findByRole('button', { name: 'Tirar dos importantes', pressed: true })).toBeInTheDocument()
    expect(screen.queryByRole('status')).toBeNull()
  })

  test('bandeira roxa pelo menu, e Ctrl+7 pelo teclado tira', async () => {
    render(<StudyScreen scope={scope} onExit={() => {}} />)
    await screen.findByText(/depressão pós-parto/)
    await userEvent.click(screen.getByRole('button', { name: 'Bandeira' }))
    await userEvent.click(screen.getByRole('button', { name: 'Bandeira Roxa' }))
    await waitFor(async () => expect((await db.cards.get('1'))!.flag).toBe(7))
    await userEvent.keyboard('{Control>}7{/Control}')
    await waitFor(async () => expect((await db.cards.get('1'))!.flag).toBe(0))
  })

  test('suspender passa para o próximo e dá para desfazer', async () => {
    render(<StudyScreen scope={scope} onExit={() => {}} />)
    await screen.findByText(/depressão pós-parto/)
    await userEvent.click(screen.getByRole('button', { name: 'Suspender' }))
    expect(await screen.findByText('Pergunta dois')).toBeInTheDocument()
    expect((await db.cards.get('1'))!.suspended).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(async () => expect((await db.cards.get('1'))!.suspended).toBe(false))
    expect(await screen.findByText(/depressão pós-parto/)).toBeInTheDocument()
  })

  test('Voltar traz o card anterior de volta, uma vez só', async () => {
    render(<StudyScreen scope={scope} onExit={() => {}} />)
    await screen.findByText(/depressão pós-parto/)
    const voltar = screen.getByRole('button', { name: 'Voltar ao card anterior' })
    expect(voltar).toBeDisabled()
    await userEvent.keyboard(' ')
    await userEvent.keyboard('3')
    await screen.findByText('Pergunta dois')
    await userEvent.click(voltar)
    expect(await screen.findByText(/depressão pós-parto/)).toBeInTheDocument()
    await waitFor(() => expect(voltar).toBeDisabled())
    expect(await db.revlog.count()).toBe(0)
  })

  test('nota com vários cards: pergunta se suspende só este ou todos', async () => {
    await db.cards.put(card('1b', { noteId: 'n-1', ord: 1, newPosition: 9 }))
    render(<StudyScreen scope={scope} onExit={() => {}} />)
    await screen.findByText(/depressão pós-parto/)
    await userEvent.click(screen.getByRole('button', { name: 'Suspender' }))
    expect((await db.cards.get('1'))!.suspended).toBe(false)
    await userEvent.click(await screen.findByRole('button', { name: 'Suspender só este' }))
    await waitFor(async () => expect((await db.cards.get('1'))!.suspended).toBe(true))
    expect((await db.cards.get('1b'))!.suspended).toBe(false)
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer' }))
    await waitFor(async () => expect((await db.cards.get('1'))!.suspended).toBe(false))
    await screen.findByText(/depressão pós-parto/)
    await userEvent.click(screen.getByRole('button', { name: 'Suspender' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Suspender todos (2)' }))
    await waitFor(async () => expect((await db.cards.get('1b'))!.suspended).toBe(true))
    expect((await db.cards.get('1'))!.suspended).toBe(true)
  })

  test('tags rápidas: acrescenta sem sair do card', async () => {
    render(<StudyScreen scope={scope} onExit={() => {}} />)
    await screen.findByText(/depressão pós-parto/)
    await userEvent.click(screen.getByRole('button', { name: 'Tags' }))
    await userEvent.type(await screen.findByRole('combobox', { name: 'Nova tag' }), 'Revisar{Enter}')
    await waitFor(async () => expect((await db.notes.get('n-1'))!.tags).toContain('Revisar'))
    expect(screen.getByText(/depressão pós-parto/)).toBeInTheDocument()
  })

  test('editar durante o estudo e voltar para o mesmo card, já corrigido', async () => {
    render(<StudyScreen scope={scope} onExit={() => {}} />)
    await screen.findByText(/depressão pós-parto/)
    await userEvent.click(screen.getByRole('button', { name: 'Editar' }))
    const texto = await screen.findByRole('textbox', { name: 'Texto' })
    texto.innerHTML = 'O {{s::*baby blues/depressão maior}} é autolimitado.'
    fireEvent.input(texto)
    await userEvent.click(screen.getByRole('button', { name: '‹ Voltar ao card' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar card' })).toBeNull())
    expect(await screen.findByText(/depressão maior/)).toBeInTheDocument()
    expect((await db.notes.get('n-1'))!.fields[0]).toContain('depressão maior')
  })
})

describe('comentário e link da questão no verso', () => {
  beforeEach(async () => {
    await db.notes.update('n-1', { comment: 'cai muito', link: 'app.medway.com.br/exam/1?question=2' })
  })

  test('por padrão ficam recolhidos e abrem com um toque', async () => {
    render(<StudyScreen scope={scope} onExit={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Mostrar resposta' }))
    expect(screen.queryByText('cai muito')).toBeNull()
    expect(screen.queryByRole('link', { name: /Abrir questão/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Comentário' }))
    await userEvent.click(screen.getByRole('button', { name: 'Link da questão' }))
    expect(screen.getByText('cai muito')).toBeInTheDocument()
    const a = screen.getByRole('link', { name: /Abrir questão/ })
    expect(a).toHaveAttribute('href', 'https://app.medway.com.br/exam/1?question=2')
    expect(a).toHaveAttribute('target', '_blank')
  })

  test('com "sempre aberto" nos Ajustes, já aparecem no verso', async () => {
    saveSettings({ colorMode: 'light', counterMode: 'numbers', showProgressBar: true, gradeButtons: 2, alwaysShowComment: true, alwaysShowLink: true })
    render(<StudyScreen scope={scope} onExit={() => {}} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Mostrar resposta' }))
    expect(await screen.findByText('cai muito')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Abrir questão/ })).toBeInTheDocument()
  })
})

test('estudar um filtrado traz cards ainda não vencidos e grava a revisão normalmente', async () => {
  await db.cards.update('1', { flag: 1 })
  await db.filteredDecks.put({ id: 'imp', name: 'Importantes', query: 'is:importante', cardLimit: 10, sortBy: 'due', mtime: 0 })
  render(<StudyScreen scope={{ kind: 'filter', filterId: 'imp', name: 'Importantes' }} onExit={() => {}} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Mostrar resposta' }))
  await userEvent.click(screen.getByRole('button', { name: /Acertei/ }))
  await waitFor(async () => expect(await db.revlog.where('cardId').equals('1').count()).toBe(1))
})

test('sublinha o número do tipo do card que está na tela', async () => {
  render(<StudyScreen scope={scope} onExit={() => {}} />)
  await screen.findByText(/depressão pós-parto/)
  const cur = document.querySelector('.counter [aria-current="true"]')
  expect(cur).not.toBeNull()
  expect(cur!.className).toMatch(/now/)
})
