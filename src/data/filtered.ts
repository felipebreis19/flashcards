import { db } from './db'
import { enqueue, notifyLocalChange, putInTx } from './sync/outbox'
import type { FilteredDeck } from '../core/model'

const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`)

export async function saveFilteredDeck(f: Omit<FilteredDeck, 'id' | 'mtime'> & { id?: string }, clock: () => number = Date.now): Promise<FilteredDeck> {
  const name = f.name.trim(), query = f.query.trim()
  if (!name) throw new Error('Dê um nome ao filtrado.')
  if (!query) throw new Error('Escreva a busca que escolhe os cards.')
  const row: FilteredDeck = { id: f.id ?? uid(), name, query, cardLimit: Math.max(1, Math.round(f.cardLimit || 100)), sortBy: f.sortBy, mtime: clock() }
  await db.transaction('rw', db.filteredDecks, db.outbox, () => putInTx('filteredDecks', [row]))
  notifyLocalChange()
  return row
}

/** Apaga só o filtrado: os cards continuam nos baralhos de origem. */
export async function deleteFilteredDeck(id: string): Promise<void> {
  await db.transaction('rw', db.filteredDecks, db.outbox, async () => {
    await db.filteredDecks.delete(id)
    await enqueue('filteredDecks', [id])
  })
  notifyLocalChange()
}
