import { db, resetDb } from './db'
import { cardOrds, createDeck, createNote, ensureSubstitutionNotetype, findDuplicate, SUBSTITUTION_NT } from './create'
import { card, cfg, decks } from '../test/fixtures'
import type { Notetype } from '../core/model'

const basic: Notetype = { id: 'basic', name: 'Básico+', kind: 'basic', fieldNames: ['Frente', 'Verso'], templates: [{ name: 'Cartão 1', front: '', back: '' }], css: '' }
const cloze: Notetype = { id: 'cloze', name: 'Omissão', kind: 'cloze', fieldNames: ['Texto', 'Verso Extra'], templates: [{ name: 'Omissão', front: '', back: '' }], css: '', extraFieldIndex: 1 }

beforeEach(async () => {
  await resetDb()
  await db.notetypes.bulkPut([basic, cloze])
  await db.decks.bulkPut(decks)
  await db.deckConfigs.put(cfg)
  await db.cards.put(card('old', { newPosition: 40 }))
})

test('omissão cria um cartão por lacuna, no fim dos novos, e enfileira para a nuvem', async () => {
  const { note, cards } = await createNote({ notetypeId: 'cloze', deckId: 'go', fields: ['{{c1::a}} e {{c2::b}} e {{c1::c}}', ''], tags: ['GO::Puerpério'], link: 'https://x.com/q' }, () => 9)
  expect(cards.map((c) => [c.ord, c.newPosition, c.deckId, c.state])).toEqual([[0, 41, 'go', 'new'], [1, 42, 'go', 'new']])
  expect(note).toMatchObject({ tags: ['GO::Puerpério'], link: 'https://x.com/q', mtime: 9, claudeSeal: false })
  expect(await db.outbox.where('table').equals('cards').count()).toBe(2)
  expect(await db.outbox.where('table').equals('notes').count()).toBe(1)
})

test('recusa nota incompleta com mensagem clara', async () => {
  await expect(createNote({ notetypeId: 'cloze', deckId: 'go', fields: ['sem lacuna', ''], tags: [] })).rejects.toThrow(/omissão/)
  await expect(createNote({ notetypeId: 'basic', deckId: 'go', fields: ['<br>', 'x'], tags: [] })).rejects.toThrow(/frente/)
  expect(cardOrds(SUBSTITUTION_NT, ['O {{s::*a/b}}'])).toEqual([0])
})

test('aviso de duplicata ignora acento e formatação', async () => {
  await createNote({ notetypeId: 'basic', deckId: 'go', fields: ['<b>Hinchey</b> III', 'x'], tags: [] })
  expect(await findDuplicate('basic', 'hinchey iii')).toBeDefined()
  expect(await findDuplicate('basic', 'hinchey iv')).toBeUndefined()
})

test('baralho e sub-baralho: cria os pais que faltam e herda as opções', async () => {
  const d = await createDeck('Neuro::Cefaleias')
  expect(d.name).toBe('Neuro::Cefaleias')
  expect((await db.decks.toArray()).map((x) => x.name)).toEqual(expect.arrayContaining(['Neuro', 'Neuro::Cefaleias']))
  const sub = await createDeck('Cards do Sucesso::6 Neuro')
  expect(sub.configId).toBe((await db.decks.get('root'))!.configId)
  expect(await db.outbox.where('table').equals('decks').count()).toBe(3)
})

test('tipo Substituição é criado uma vez só', async () => {
  await ensureSubstitutionNotetype(); await ensureSubstitutionNotetype()
  expect((await db.notetypes.toArray()).filter((n) => n.kind === 'substitution')).toHaveLength(1)
})
