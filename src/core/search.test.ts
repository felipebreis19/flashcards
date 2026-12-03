import { cardTypeName, dueLabel, dueKey, fold, missingClozeOrds, noteSearchText, parseQuery, plainText, searchCards, sortField, type Collection } from './search'
import { card, decks, note } from '../test/fixtures'
import type { Notetype } from './model'

const basic: Notetype = { id: 'basic', name: 'Básico', kind: 'basic', fieldNames: ['Frente', 'Verso'], templates: [{ name: 'Cartão 1', front: '', back: '' }], css: '' }
const cloze: Notetype = { id: 'cloze', name: 'Omissão', kind: 'cloze', fieldNames: ['Texto', 'Verso Extra'], templates: [{ name: 'Omissão', front: '', back: '' }], css: '' }

function col(): Collection {
  const notes = [
    note('n-a', ['CIR::Coloprocto::Diverticulite'], { fields: ['Cite o tratamento da <b>Hinchey&nbsp;III</b>', 'Hártmann ou anastomose'] }),
    note('n-b', ['GO::Obstetrícia::Puerpério'], { notetypeId: 'cloze', fields: ['O {{c1::baby blues}} é autolimitado', ''] }),
  ]
  return {
    cards: [card('a', { deckId: 'go', state: 'review', dueDay: 20000, flag: 1 }), card('b', { deckId: 'cm', suspended: true })],
    notes: new Map(notes.map((n) => [n.id, n])),
    decks: new Map(decks.map((d) => [d.id, d])),
    notetypes: new Map([basic, cloze].map((n) => [n.id, n])),
  }
}

test('texto puro e sem acento', () => {
  expect(plainText('a<br>b&nbsp;<i>c</i> &amp; d')).toBe('a b c & d')
  expect(fold('Hártmann')).toBe('hartmann')
  expect(noteSearchText(col().notes.get('n-b')!)).toContain('baby blues')
})

test('busca parcial sem acento acha Hartmann', () => {
  expect(searchCards(col(), 'hartm', {}).map((c) => c.id)).toEqual(['a'])
  expect(searchCards(col(), 'HINCHEY iii', {}).map((c) => c.id)).toEqual(['a'])
  expect(searchCards(col(), '-hartm', {}).map((c) => c.id)).toEqual(['b'])
  expect(searchCards(col(), '"baby blues"', {}).map((c) => c.id)).toEqual(['b'])
})

test('filtros da barra lateral e da busca', () => {
  const c = col()
  expect(searchCards(c, '', { tag: 'cir' }).map((x) => x.id)).toEqual(['a'])
  expect(searchCards(c, '', { tag: 'CIR::Colo' }).length).toBe(0)
  expect(searchCards(c, '', { deck: 'Cards do Sucesso' }).length).toBe(2)
  expect(searchCards(c, '', { deck: 'Cards do Sucesso::1 CM' }).map((x) => x.id)).toEqual(['b'])
  expect(searchCards(c, '', { flag: 1 }).map((x) => x.id)).toEqual(['a'])
  expect(searchCards(c, '', { state: 'suspended' }).map((x) => x.id)).toEqual(['b'])
  expect(searchCards(c, '', { notetypeId: 'cloze' }).map((x) => x.id)).toEqual(['b'])
  expect(searchCards(c, 'tag:go is:new', {}).map((x) => x.id)).toEqual(['b'])
  expect(searchCards(c, 'flag:1 deck:"cards do sucesso::3 go"', {}).map((x) => x.id)).toEqual(['a'])
  expect(parseQuery('-tag:x "a b"')).toEqual([{ kind: 'tag', value: 'x', neg: true }, { kind: 'text', value: 'a b', neg: false }])
})

test('colunas: tipo, vencimento e campo de ordenação', () => {
  const c = col()
  expect(cardTypeName(card('x', { ord: 1 }), cloze)).toBe('Cartão 2')
  expect(cardTypeName(card('x'), basic)).toBe('Cartão 1')
  expect(dueLabel(card('x', { newPosition: 1302 }))).toBe('Novo #1302')
  expect(dueLabel(card('x', { state: 'review', dueDay: 20649, suspended: true }))).toBe('(15/07/2026)')
  expect(dueKey(card('x', { state: 'review', dueDay: 5 }))).toBeLessThan(dueKey(card('y')))
  expect(sortField(c.notes.get('n-b')!, cloze)).toBe('O baby blues é autolimitado')
})

test('omissões novas sem cartão', () => {
  expect(missingClozeOrds('{{c1::a}} {{c3::b}}', [0])).toEqual([2])
})

test('coluna Resposta por tipo de nota', async () => {
  const { answerText } = await import('./search')
  const c = col()
  expect(answerText(card('a'), c.notes.get('n-a')!, basic)).toBe('Hártmann ou anastomose')
  expect(answerText(card('b'), c.notes.get('n-b')!, cloze)).toBe('baby blues')
  const sub: Notetype = { ...basic, id: 's', kind: 'substitution' }
  expect(answerText(card('x'), note('x', [], { fields: ['é {{s::*baby blues/depressão}}'] }), sub)).toBe('baby blues')
})

test('procurar só na frente, no verso ou no comentário', () => {
  const c = col()
  c.notes.get('n-a')!.comment = 'lembrar da sigmoide'
  const only = (w: Partial<import('./search').SearchIn>) => (n: import('./model').Note) => noteSearchText(n, undefined, { front: false, back: false, comment: false, ...w })
  expect(searchCards(c, 'hartm', {}, only({ front: true })).length).toBe(0)
  expect(searchCards(c, 'hartm', {}, only({ back: true })).map((x) => x.id)).toEqual(['a'])
  expect(searchCards(c, 'sigmoide', {}, only({ front: true, back: true })).length).toBe(0)
  expect(searchCards(c, 'sigmoide', {}, only({ comment: true })).map((x) => x.id)).toEqual(['a'])
})

test('OU, parênteses e os termos novos (is:due, has:link, is:claude, lapses:)', () => {
  const c = col()
  c.notes.get('n-a')!.link = 'https://x'
  c.notes.get('n-b')!.claudeSeal = true
  c.cards[1].lapses = 4
  expect(searchCards(c, '(tag:GO or tag:CIR)', {}).length).toBe(2)
  expect(searchCards(c, '(tag:GO or tag:CIR) -(deck:"Cards do Sucesso::3 GO")', {}).map((x) => x.id)).toEqual(['b'])
  expect(searchCards(c, 'has:link', {}).map((x) => x.id)).toEqual(['a'])
  expect(searchCards(c, 'is:claude', {}).map((x) => x.id)).toEqual(['b'])
  expect(searchCards(c, 'lapses:3', {}).map((x) => x.id)).toEqual(['b'])
  // card a vence no dia 20000: vencido numa data posterior, não numa anterior
  expect(searchCards(c, 'is:due', {}, undefined, 20001 * 86_400_000 + 12 * 3_600_000).map((x) => x.id)).toEqual(['a'])
  expect(searchCards(c, 'is:due', {}, undefined, 19990 * 86_400_000).length).toBe(0)
  expect(searchCards(c, '', {}).length).toBe(2)
})
