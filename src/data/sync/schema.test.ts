import { fromRow, remoteTable, SYNC_TABLES, toRow } from './schema'
import { card, cfg, decks, note } from '../../test/fixtures'
import type { Notetype, RevlogEntry } from '../../core/model'

const nt: Notetype = { id: 'basic', name: 'Básico', kind: 'basic', fieldNames: ['Frente', 'Verso'], templates: [{ name: 'c1', front: '{{Frente}}', back: '{{Verso}}' }], css: '', extraFieldIndex: 1 }
const rev: RevlogEntry = { id: 1_764_700_000_000, cardId: 'a', ease: 3, ivl: 4, lastIvl: 1, ease_factor: 2500, timeMs: 8000, kind: 'review' }

test('ida e volta preserva todos os campos de cada tipo', () => {
  const samples = { notetypes: nt, notes: note('n', ['GO::Obstetrícia']), cards: card('c', { stability: 3.2, dueDay: 10 }), decks: decks[0], deckConfigs: cfg, revlog: rev } as const
  for (const [t, obj] of Object.entries(samples)) {
    expect(fromRow(t as keyof typeof samples, toRow(t as keyof typeof samples, obj as never))).toEqual(obj)
  }
})

test('colunas em snake_case, com ease_factor intacto', () => {
  expect(toRow('cards', card('c'))).toHaveProperty('due_day')
  expect(toRow('revlog', rev)).toHaveProperty('ease_factor', 2500)
  expect(toRow('deckConfigs', cfg)).toHaveProperty('fsrs_params')
})

test('fromRow ignora as colunas de controle do servidor', () => {
  const row = { ...toRow('decks', decks[0]), user_id: 'u', updated_at: '2026-12-02T00:00:00Z', deleted: false }
  expect(fromRow('decks', row)).toEqual(decks[0])
})

test('nomes das tabelas remotas', () => {
  expect(remoteTable('deckConfigs')).toBe('deck_configs')
  expect(remoteTable('noteHistory')).toBe('note_history')
  expect(SYNC_TABLES).toContain('media')
})
