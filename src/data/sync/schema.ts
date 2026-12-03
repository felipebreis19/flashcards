import type { Card, Deck, DeckConfig, FilteredDeck, Note, Notetype, RevlogEntry } from '../../core/model'

/** Versão perdedora de uma edição concorrente. data = linha em snake_case (formato do servidor). */
export interface HistoryEntry { id: string; kind: 'note' | 'card'; key: string; data: Record<string, unknown>; savedAt: number }
/** Linha do índice de imagens na nuvem; o arquivo em si vai para o Storage. */
export interface MediaIndex { id: string; type: string; size: number }

export interface SyncTypes {
  notetypes: Notetype; notes: Note; cards: Card; decks: Deck; deckConfigs: DeckConfig; revlog: RevlogEntry; noteHistory: HistoryEntry; media: MediaIndex; filteredDecks: FilteredDeck
}
export type SyncTable = keyof SyncTypes
export type Row = Record<string, unknown>

/** Ordem de aplicação: dependências antes (tipos, baralhos) e imagens por último. */
export const SYNC_TABLES: SyncTable[] = ['notetypes', 'decks', 'deckConfigs', 'notes', 'cards', 'revlog', 'noteHistory', 'filteredDecks', 'media']

const FIELDS: { [T in SyncTable]: (keyof SyncTypes[T])[] } = {
  notetypes: ['id', 'name', 'kind', 'fieldNames', 'templates', 'css', 'extraFieldIndex'],
  notes: ['id', 'notetypeId', 'fields', 'tags', 'claudeSeal', 'comment', 'mtime', 'link'],
  cards: ['id', 'noteId', 'ord', 'deckId', 'state', 'suspended', 'buried', 'dueDay', 'dueAt', 'newPosition', 'ivl', 'ease', 'reps', 'lapses',
    'stepIndex', 'flag', 'mtime', 'stability', 'difficulty', 'lastReview'],
  decks: ['id', 'name', 'configId'],
  deckConfigs: ['id', 'learnSteps', 'relearnSteps', 'newPerDay', 'reviewsPerDay', 'graduatingIvl', 'easyIvl', 'startingEase', 'easyBonus',
    'hardFactor', 'ivlFactor', 'maxIvl', 'lapseMult', 'minLapseIvl', 'leechThreshold', 'fsrsParams', 'desiredRetention'],
  revlog: ['id', 'cardId', 'ease', 'ivl', 'lastIvl', 'ease_factor', 'timeMs', 'kind'],
  noteHistory: ['id', 'kind', 'key', 'data', 'savedAt'],
  media: ['id', 'type', 'size'],
  filteredDecks: ['id', 'name', 'query', 'cardLimit', 'sortBy', 'mtime'],
}

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())

export const remoteTable = (t: SyncTable) => snake(t)

/** Tabelas em que a edição mais recente vence pelo mtime (o perdedor vai para o histórico). */
export const hasMtime = (t: SyncTable): t is 'notes' | 'cards' => t === 'notes' || t === 'cards'

export function toRow<T extends SyncTable>(t: T, obj: SyncTypes[T]): Row {
  const row: Row = {}
  for (const f of FIELDS[t]) {
    const v = (obj as unknown as Row)[f as string]
    row[snake(f as string)] = v === undefined ? null : v
  }
  return row
}

export function fromRow<T extends SyncTable>(t: T, row: Row): SyncTypes[T] {
  const obj: Row = {}
  for (const f of FIELDS[t]) {
    const v = row[snake(f as string)]
    // campos opcionais ausentes voltam como ausentes, não como null
    if (v === null && (f === 'extraFieldIndex' || f === 'link')) continue
    obj[f as string] = v === undefined ? null : v
  }
  return obj as unknown as SyncTypes[T]
}
