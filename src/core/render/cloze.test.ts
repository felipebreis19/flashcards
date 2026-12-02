import { renderCloze, clozeOrds } from './cloze'
import { text } from '../../test/html'

const SRC = '{{c1::Pré-natal}} e {{c2::puerpério::fase}}'
test('cloze c2 ativo com dica', () => {
  expect(text(renderCloze(SRC, 1, 'front'))).toBe('Pré-natal e [fase]')
  expect(renderCloze(SRC, 1, 'back')).toContain('<span class="fc-resolved">puerpério</span>')
})
test('lacuna sem dica vira […]', () => {
  expect(text(renderCloze(SRC, 0, 'front'))).toBe('[…] e puerpério')
})
test('mesmo número em dois lugares esconde os dois', () => {
  expect(text(renderCloze('{{c1::a}} {{c1::b}}', 0, 'front'))).toBe('[…] […]')
})
test('HTML dentro da lacuna', () => {
  expect(renderCloze('{{c1::<b>x</b>}}', 0, 'back')).toContain('<span class="fc-resolved"><b>x</b></span>')
})
test('clozeOrds lista os números usados', () => {
  expect(clozeOrds('{{c1::a}} {{c3::b}} {{c1::c}}')).toEqual([0, 2])
})
