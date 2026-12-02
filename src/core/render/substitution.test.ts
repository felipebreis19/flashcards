import { renderSubstitution } from './substitution'
import { text } from '../../test/html'

const SRC = 'O {{s::*baby blues/depressão pós-parto}} é autolimitado{{s::*/a}} e caracteriza-se por labilidade emocional.'

test('frente mostra as opções na etiqueta, sem revelar qual é a certa', () => {
  const h = renderSubstitution(SRC, 'front')
  expect(text(h)).toBe('O baby blues/depressão pós-parto é autolimitado(a) e caracteriza-se por labilidade emocional.')
  expect(h.match(/class="fc-sub"/g)).toHaveLength(2)
  expect(h).not.toContain('*')
})
test('verso substitui no lugar e realça a palavra inteira', () => {
  const h = renderSubstitution(SRC, 'back')
  expect(text(h)).toBe('O baby blues é autolimitado e caracteriza-se por labilidade emocional.')
  expect(h).toContain('<span class="fc-resolved">baby blues</span>')
  expect(h).toContain('<span class="fc-resolved">autolimitado</span>')
  expect(h).not.toContain('fc-sub')
})
test('HTML dentro das opções e barra escapada', () => {
  expect(text(renderSubstitution('{{s::*<b>A\\/B</b>/C}}', 'back'))).toBe('A/B')
  expect(text(renderSubstitution('{{s::*<b>A\\/B</b>/C}}', 'front'))).toBe('A/B/C')
})
test('correta no meio da lista', () => {
  expect(text(renderSubstitution('{{s::X/*Y/Z}}', 'back'))).toBe('Y')
})
test('texto sem campos fica igual', () => {
  expect(renderSubstitution('nada aqui', 'front')).toBe('nada aqui')
})
