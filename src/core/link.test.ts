import { linkHost, safeLink } from './link'

test('aceita só http(s) e completa o https://', () => {
  expect(safeLink('app.medway.com.br/exam/1?question=2')).toBe('https://app.medway.com.br/exam/1?question=2')
  expect(safeLink(' https://x.com/a ')).toBe('https://x.com/a')
  expect(safeLink('javascript:alert(1)')).toBe('')
  expect(safeLink('')).toBe('')
  expect(linkHost('https://app.medway.com.br/exam')).toBe('medway.com.br')
})
