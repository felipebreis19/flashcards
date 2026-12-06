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

test('omissões aninhadas (estilo Anki)', () => {
  const src = 'baixa estatura quando {{c1::DP inferior a {{c2::-2}}}} ou {{c1::abaixo do percentil {{c2::3}}}}'
  expect(clozeOrds(src)).toEqual([0, 1])
  expect(text(renderCloze(src, 0, 'front'))).toBe('baixa estatura quando […] ou […]')
  expect(text(renderCloze(src, 0, 'back'))).toBe('baixa estatura quando DP inferior a -2 ou abaixo do percentil 3')
  expect(text(renderCloze(src, 1, 'front'))).toBe('baixa estatura quando DP inferior a […] ou abaixo do percentil […]')
  expect(renderCloze(src, 1, 'back')).toContain('<span class="fc-resolved">-2</span>')
  expect(renderCloze(src, 1, 'back')).not.toContain('{{')
})

test('dica só no nível da própria omissão', () => {
  expect(text(renderCloze('{{c1::a {{c2::b::dica2}}::dica1}}', 0, 'front'))).toBe('[dica1]')
  expect(text(renderCloze('{{c1::a {{c2::b::dica2}}::dica1}}', 1, 'front'))).toBe('a [dica2]')
})

test('chaves soltas ficam como texto', () => {
  expect(renderCloze('x }} y {{c1::z', 0, 'front')).toBe('x }} y {{c1::z')
})
