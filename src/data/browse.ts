import { db } from './db'
import { enqueue, notifyLocalChange, putInTx, putMediaAndEnqueue } from './sync/outbox'
import { rememberMediaUrl } from './media'
import { missingClozeOrds, type Collection } from '../core/search'
import { occlusionOrds } from '../core/occlusionEdit'
import type { Card, Flag, Note } from '../core/model'

export async function loadCollection(): Promise<Collection> {
  const [cards, notes, decks, notetypes] = await Promise.all([db.cards.toArray(), db.notes.toArray(), db.decks.toArray(), db.notetypes.toArray()])
  return {
    cards,
    notes: new Map(notes.map((n) => [n.id, n])),
    decks: new Map(decks.map((d) => [d.id, d])),
    notetypes: new Map(notetypes.map((n) => [n.id, n])),
  }
}

/**
 * Grava a nota editada (mtime novo, para vencer na sincronização).
 * Numa omissão, cria os cartões das lacunas novas ({{c3::…}}) no mesmo baralho, como o Anki.
 */
export async function saveNote(edited: Note, clock: () => number = Date.now): Promise<{ note: Note; newCards: Card[]; removedCards: string[] }> {
  const note: Note = { ...edited, mtime: clock() }
  let newCards: Card[] = []
  let removedCards: string[] = []
  await db.transaction('rw', db.notes, db.cards, db.notetypes, db.outbox, async () => {
    const nt = await db.notetypes.get(note.notetypeId)
    if (nt?.kind === 'cloze' || nt?.kind === 'image-occlusion') {
      const existing = await db.cards.where('noteId').equals(note.id).toArray()
      const wanted = nt.kind === 'cloze' ? null : occlusionOrds(note.fields[0] ?? '')
      const missing = wanted ? wanted.filter((o) => !existing.some((c) => c.ord === o)) : missingClozeOrds(note.fields[0] ?? '', existing.map((c) => c.ord))
      // oclusão: o grupo apagado no editor leva o cartão junto (não sobra cartão sem área para perguntar)
      if (wanted && wanted.length) {
        removedCards = existing.filter((c) => !wanted.includes(c.ord)).map((c) => c.id)
        if (removedCards.length) { await db.cards.bulkDelete(removedCards); await enqueue('cards', removedCards) }
      }
      if (missing.length && existing.length) {
        const last = (await db.cards.toArray()).reduce((m, c) => Math.max(m, c.newPosition ?? 0), 0)
        newCards = missing.map((ord, i): Card => ({
          id: `${note.id}:${ord}`, noteId: note.id, ord, deckId: existing[0].deckId, state: 'new', suspended: false, buried: false,
          dueDay: null, dueAt: null, newPosition: last + 1 + i, ivl: 0, ease: 2500, reps: 0, lapses: 0, stepIndex: 0, flag: 0,
          mtime: note.mtime, stability: null, difficulty: null, lastReview: null,
        }))
        await putInTx('cards', newCards)
      }
    }
    await putInTx('notes', [note])
  })
  notifyLocalChange()
  return { note, newCards, removedCards }
}

export type CardPatch = Partial<Pick<Card, 'flag' | 'suspended' | 'deckId'>>

export async function updateCards(ids: string[], patch: CardPatch, clock: () => number = Date.now): Promise<Card[]> {
  let out: Card[] = []
  await db.transaction('rw', db.cards, db.outbox, async () => {
    const now = clock()
    const cards = (await db.cards.bulkGet(ids)).filter((c): c is Card => !!c)
    out = cards.map((c) => ({ ...c, ...patch, mtime: now }))
    await putInTx('cards', out)
  })
  notifyLocalChange()
  return out
}

export const setFlag = (ids: string[], flag: Flag) => updateCards(ids, { flag })

/** Suspende ou reativa todos os cartões da nota (todas as omissões/oclusões juntas). */
export async function setNoteSuspended(noteId: string, suspended: boolean, clock: () => number = Date.now): Promise<{ cards: Card[]; before: Card[] }> {
  const before = await db.cards.where('noteId').equals(noteId).toArray()
  const cards = await updateCards(before.map((c) => c.id), { suspended }, clock)
  return { cards, before }
}

/** Apaga a nota e todos os cartões dela (o histórico de revisões fica). */
export async function deleteNote(noteId: string): Promise<string[]> {
  let cardIds: string[] = []
  await db.transaction('rw', db.notes, db.cards, db.outbox, async () => {
    cardIds = (await db.cards.where('noteId').equals(noteId).primaryKeys()) as string[]
    await db.cards.bulkDelete(cardIds)
    await db.notes.delete(noteId)
    await enqueue('cards', cardIds)
    await enqueue('notes', [noteId])
  })
  notifyLocalChange()
  return cardIds
}

/** Guarda uma imagem colada no editor e devolve o nome do arquivo e o endereço local para exibir. */
export async function storePastedImage(file: Blob, clock: () => number = Date.now): Promise<{ name: string; url: string }> {
  const ext = (file.type.split('/')[1] ?? 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '')
  const name = `colado-${clock()}-${Math.random().toString(36).slice(2, 8)}.${ext || 'png'}`
  const data = await file.arrayBuffer()
  await putMediaAndEnqueue([{ name, data, type: file.type || 'image/png' }])
  const url = URL.createObjectURL(new Blob([data], { type: file.type || 'image/png' }))
  rememberMediaUrl(name, url)
  return { name, url }
}
