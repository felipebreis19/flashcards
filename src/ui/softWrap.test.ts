import { describe, expect, it } from 'vitest'
import { softWrap } from './softWrap'

describe('softWrap', () => {
  it('troca &nbsp; isolado por espaço comum', () => {
    expect(softWrap('<em>idoso</em>&nbsp;→&nbsp;<b>beta</b>')).toBe('<em>idoso</em> → <b>beta</b>')
    expect(softWrap('a b')).toBe('a b')
  })
  it('mantém sequências de &nbsp; (recuo proposital)', () => {
    expect(softWrap('a&nbsp;&nbsp;b')).toBe('a&nbsp;&nbsp;b')
  })
  it('não mexe em atributos', () => {
    expect(softWrap('<img alt="x&nbsp;y" src="a.png">')).toBe('<img alt="x&nbsp;y" src="a.png">')
  })
})
