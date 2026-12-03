import { db } from './db'
import { notifyLocalChange, putInTx } from './sync/outbox'
import { clozeOrds } from '../core/render/cloze'
import { occlusionOrds } from '../core/occlusionEdit'
import { plainText, fold } from '../core/search'
import type { Card, Deck, Note, Notetype } from '../core/model'

const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`)

/** Tipo de nota "Substituição" do app (não existe no Anki): criado na primeira vez que for usado. */
export const SUBSTITUTION_NT: Notetype = {
  id: 'fc-substituicao', name: 'Substituição', kind: 'substitution', fieldNames: ['Texto', 'Verso Extra'],
  templates: [{ name: 'Substituição', front: '', back: '' }], css: '', extraFieldIndex: 1,
}

export async function ensureSubstitutionNotetype(): Promise<Notetype> {
  const has = await db.notetypes.get(SUBSTITUTION_NT.id)
  if (has) return has
  await db.transaction('rw', db.notetypes, db.outbox, () => putInTx('notetypes', [SUBSTITUTION_NT]))
  notifyLocalChange()
  return SUBSTITUTION_NT
}

/** Quais cartões a nota gera: omissão = um por lacuna; o resto = um cartão. Vazio = nota incompleta. */
export function cardOrds(nt: Notetype, fields: string[]): number[] {
  if (nt.kind === 'cloze') return clozeOrds(fields[0] ?? '')
  if (nt.kind === 'substitution') return /\{\{s::[\s\S]*?\}\}/.test(fields[0] ?? '') ? [0] : []
  if (nt.kind === 'image-occlusion') return /<img/i.test(fields[1] ?? '') ? occlusionOrds(fields[0] ?? '') : []
  return plainText(fields[0] ?? '') || /<img/i.test(fields[0] ?? '') ? [0] : []
}

/** Nota com a mesma frente (texto puro, sem acento) já existente, para avisar de duplicata. */
export async function findDuplicate(notetypeId: string, front: string): Promise<Note | undefined> {
  const key = fold(plainText(front))
  if (!key) return undefined
  return db.notes.filter((n) => n.notetypeId === notetypeId).filter((n) => fold(plainText(n.fields[0] ?? '')) === key).first()
}

export interface NewNote {
  notetypeId: string; deckId: string; fields: string[]; tags: string[]
  comment?: string; link?: string; claudeSeal?: boolean
}

/** Cria a nota e os cartões dela como novos, no fim da fila de novos do app. */
export async function createNote(input: NewNote, clock: () => number = Date.now): Promise<{ note: Note; cards: Card[] }> {
  const nt = await db.notetypes.get(input.notetypeId)
  if (!nt) throw new Error('Tipo de nota não encontrado')
  const ords = cardOrds(nt, input.fields)
  if (!ords.length) {
    throw new Error(nt.kind === 'cloze' ? 'Marque pelo menos uma omissão, como {{c1::texto}}.'
      : nt.kind === 'substitution' ? 'Marque pelo menos uma substituição, como {{s::*certo/errado}}.'
      : nt.kind === 'image-occlusion' ? 'Escolha a imagem e marque pelo menos uma área para esconder.'
      : 'Preencha a frente do card.')
  }
  const now = clock()
  const note: Note = {
    id: uid(), notetypeId: nt.id, fields: input.fields, tags: input.tags, claudeSeal: input.claudeSeal ?? false,
    comment: input.comment ?? '', mtime: now, ...(input.link ? { link: input.link } : {}),
  }
  let cards: Card[] = []
  await db.transaction('rw', db.notes, db.cards, db.outbox, async () => {
    const last = (await db.cards.toArray()).reduce((m, c) => Math.max(m, c.newPosition ?? 0), 0)
    cards = ords.map((ord, i): Card => ({
      id: `${note.id}:${ord}`, noteId: note.id, ord, deckId: input.deckId, state: 'new', suspended: false, buried: false,
      dueDay: null, dueAt: null, newPosition: last + 1 + i, ivl: 0, ease: 2500, reps: 0, lapses: 0, stepIndex: 0, flag: 0,
      mtime: now, stability: null, difficulty: null, lastReview: null,
    }))
    await putInTx('notes', [note])
    await putInTx('cards', cards)
  })
  notifyLocalChange()
  return { note, cards }
}

/** Cria o baralho "A::B::C" (e os pais que faltarem), com as opções do baralho pai ou do primeiro que existir. */
export async function createDeck(fullName: string): Promise<Deck> {
  const parts = fullName.split('::').map((p) => p.trim()).filter(Boolean)
  if (!parts.length) throw new Error('Dê um nome ao baralho.')
  let created: Deck | undefined
  await db.transaction('rw', db.decks, db.deckConfigs, db.outbox, async () => {
    const all = await db.decks.toArray()
    const byName = new Map(all.map((d) => [d.name.toLowerCase(), d]))
    const fallbackCfg = all[0]?.configId ?? (await db.deckConfigs.toCollection().first())?.id ?? '1'
    const fresh: Deck[] = []
    let configId = fallbackCfg
    for (let i = 0; i < parts.length; i++) {
      const name = parts.slice(0, i + 1).join('::')
      const has = byName.get(name.toLowerCase())
      if (has) { configId = has.configId; created = has; continue }
      const d: Deck = { id: uid(), name, configId }
      byName.set(name.toLowerCase(), d)
      fresh.push(d)
      created = d
    }
    if (fresh.length) await putInTx('decks', fresh)
  })
  notifyLocalChange()
  return created!
}
