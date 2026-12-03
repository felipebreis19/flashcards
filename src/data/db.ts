import Dexie, { type Table } from 'dexie'
import type { Card, Deck, DeckConfig, FilteredDeck, Note, Notetype, RevlogEntry } from '../core/model'
import type { HistoryEntry, SyncTable } from './sync/schema'

export interface MediaFile { name: string; data: ArrayBuffer; type: string }
export interface MetaEntry { key: string; value: unknown }
/** Uma linha alterada no aparelho que ainda não subiu. key = id da linha (nome do arquivo, em media). */
export interface OutboxEntry {
  seq?: number; table: SyncTable; key: string | number
  /** mtime da linha antes da primeira edição pendente (notes/cards): separa conflito de versão anterior */
  base?: number
}

export class FcDb extends Dexie {
  notetypes!: Table<Notetype, string>
  notes!: Table<Note, string>
  cards!: Table<Card, string>
  decks!: Table<Deck, string>
  deckConfigs!: Table<DeckConfig, string>
  revlog!: Table<RevlogEntry, number>
  media!: Table<MediaFile, string>
  meta!: Table<MetaEntry, string>
  outbox!: Table<OutboxEntry, number>
  noteHistory!: Table<HistoryEntry, string>
  filteredDecks!: Table<FilteredDeck, string>

  constructor(name = 'flashcards') {
    super(name)
    this.version(1).stores({
      notetypes: 'id',
      notes: 'id, *tags',
      cards: 'id, noteId, deckId, state, dueDay, dueAt',
      decks: 'id, name',
      deckConfigs: 'id',
      revlog: 'id, cardId',
      media: 'name',
      meta: 'key',
    })
    this.version(2).stores({
      outbox: '++seq, &[table+key]',
      noteHistory: 'id, key',
    })
    this.version(3).stores({ filteredDecks: 'id' })
  }
}

export const db = new FcDb()

export async function resetDb(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })
}
