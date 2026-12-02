import Dexie, { type Table } from 'dexie'
import type { Card, Deck, DeckConfig, Note, Notetype, RevlogEntry } from '../core/model'

export interface MediaFile { name: string; data: ArrayBuffer; type: string }
export interface MetaEntry { key: string; value: unknown }

export class FcDb extends Dexie {
  notetypes!: Table<Notetype, string>
  notes!: Table<Note, string>
  cards!: Table<Card, string>
  decks!: Table<Deck, string>
  deckConfigs!: Table<DeckConfig, string>
  revlog!: Table<RevlogEntry, number>
  media!: Table<MediaFile, string>
  meta!: Table<MetaEntry, string>

  constructor() {
    super('flashcards')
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
  }
}

export const db = new FcDb()

export async function resetDb(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })
}
