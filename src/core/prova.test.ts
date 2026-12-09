import { describe, expect, it } from 'vitest'
import { makeProvaTag, provaNames } from './prova'

describe('makeProvaTag', () => {
  it('junta nome e ano', () => {
    expect(makeProvaTag('SUS-SP', '2025')).toBe('Prova::SUS-SP::2025')
  })
  it('aceita o texto colado da Medway', () => {
    expect(makeProvaTag('FAMEMA - SP - 2026 | R1', '')).toBe('Prova::FAMEMA-SP::2026')
    expect(makeProvaTag('SUS - SP', '2025')).toBe('Prova::SUS-SP::2025')
  })
  it('troca espaços por _ e tira Prova:: digitado', () => {
    expect(makeProvaTag('Prova::Santa Casa RP', '2022')).toBe('Prova::Santa_Casa_RP::2022')
  })
  it('reaproveita a grafia de uma prova que já existe', () => {
    expect(makeProvaTag('famema-sp', '2025', ['Prova::FAMEMA-SP::2026'])).toBe('Prova::FAMEMA-SP::2025')
  })
  it('sem nome ou sem ano válido não cria nada', () => {
    expect(makeProvaTag('', '2025')).toBeNull()
    expect(makeProvaTag('SUS-SP', '')).toBeNull()
    expect(makeProvaTag('SUS-SP', '25')).toBeNull()
  })
})

it('provaNames lista cada prova uma vez', () => {
  expect(provaNames(['Prova::SUS-SP::2025', 'Prova::SUS-SP::2026', 'GO::Obstetrícia', 'prova::FAMEMA-SP::2026'])).toEqual(['SUS-SP', 'FAMEMA-SP'])
})
