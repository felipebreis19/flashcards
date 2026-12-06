import { describe, expect, it } from 'vitest'
import { provaLabels } from './StudyScreen'

describe('provaLabels', () => {
  it('mostra prova e ano a partir das tags Prova::', () => {
    expect(provaLabels(['CM::Endocrinologia::Diabetes', 'Prova::FAMEMA-SP::2026', 'Claude'])).toEqual(['FAMEMA-SP 2026'])
  })
  it('aceita várias provas e troca _ por espaço', () => {
    expect(provaLabels(['Prova::SUS-SP::2025', 'prova::SCM_RP::2022'])).toEqual(['SUS-SP 2025', 'SCM RP 2022'])
  })
  it('ignora tag sem nome de prova', () => {
    expect(provaLabels(['Prova', 'iamspe::alta'])).toEqual([])
  })
})
