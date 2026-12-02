import { renderCard } from './index'
import { text } from '../../test/html'
import type { Note, Notetype } from '../model'

const nt = (over: Partial<Notetype>): Notetype => ({ id: 't', name: 'x', kind: 'basic', fieldNames: ['Frente', 'Verso'], templates: [], css: '', ...over })
const n = (fields: string[]): Note => ({ id: 'n', notetypeId: 't', fields, tags: [], claudeSeal: false, comment: '', mtime: 0 })

test('básico: frente e verso (verso substitui a frente)', () => {
  expect(text(renderCard(n(['P?', 'R.']), nt({}), 0, 'front'))).toBe('P?')
  expect(text(renderCard(n(['P?', 'R.']), nt({}), 0, 'back'))).toBe('P?R.')
})
test('cloze com campo extra no verso', () => {
  const t = nt({ kind: 'cloze', fieldNames: ['Texto', 'Verso Extra'], extraFieldIndex: 1 })
  expect(text(renderCard(n(['{{c1::a}}', 'extra']), t, 0, 'back'))).toBe('aextra')
  expect(text(renderCard(n(['{{c1::a}}', 'extra']), t, 0, 'front'))).toBe('[…]')
})
test('substituição', () => {
  const t = nt({ kind: 'substitution', fieldNames: ['Texto', 'Verso Extra'], extraFieldIndex: 1 })
  expect(text(renderCard(n(['{{s::*a/b}}', '']), t, 0, 'back'))).toBe('a')
})
test('oclusão com cabeçalho', () => {
  const t = nt({ kind: 'image-occlusion', fieldNames: ['Oclusão', 'Imagem', 'Cabeçalho', 'Verso Extra', 'Comentário'], extraFieldIndex: 3 })
  const h = renderCard(n(['{{c1::image-occlusion:rect:left=.1:top=.1:width=.1:height=.1}}', '<img src="a.png">', 'Título', '', '']), t, 0, 'front')
  expect(h).toContain('Título')
  expect(h).toContain('fc-io-mask active')
})
