import { db } from './db'
import { enqueue, notifyLocalChange, putInTx } from './sync/outbox'
import { buildFilteredQueue, buildQueue, type Counts, type DoneToday, type Scope } from '../core/queue'
import { filterPool } from '../core/filtered'
import { answerCard, DEFAULT_FSRS_PARAMS } from '../core/fsrs'
import { studyDay } from '../core/days'
import type { Card, Deck, DeckConfig, Ease, Note } from '../core/model'

export interface Session {
  readonly scope: Scope
  current: Card | null
  counts: Counts
  doneInSession: number
  /** timeMs: tempo gasto no card (limitado a 60 s, como no Anki) */
  answer(ease: Ease, timeMs?: number): Promise<void>
  /** Há uma resposta para desfazer (só a última, uma vez). */
  readonly canUndo: boolean
  /** Desfaz a última resposta: o card volta como estava e a revisão é apagada. */
  undo(): Promise<boolean>
  /** Card mudou fora da sessão (bandeira, suspenso, baralho): atualiza e refaz a fila. */
  updateCard(card: Card): void
  /** Nota editada durante o estudo (texto, tags): atualiza e refaz a fila. */
  updateNote(note: Note): void
  /** Cartões apagados durante o estudo (ex.: área removida na oclusão). */
  removeCards(ids: string[]): void
}

const fallbackCfg: DeckConfig = { id: 'default', learnSteps: [1, 10], relearnSteps: [10], newPerDay: 20, reviewsPerDay: 200, graduatingIvl: 1,
  easyIvl: 4, startingEase: 2.5, easyBonus: 1.3, hardFactor: 1.2, ivlFactor: 1, maxIvl: 36500, lapseMult: 0, minLapseIvl: 1, leechThreshold: 8, fsrsParams: DEFAULT_FSRS_PARAMS, desiredRetention: 0.9 }

export async function startSession(scope: Scope, clock: () => number = Date.now): Promise<Session> {
  const [cards, notes, decks, cfgs] = await Promise.all([db.cards.toArray(), db.notes.toArray(), db.decks.toArray(), db.deckConfigs.toArray()])
  const noteMap = new Map<string, Note>(notes.map((n) => [n.id, n]))
  const configs = new Map(cfgs.map((c) => [c.id, c]))
  const deckById = new Map<string, Deck>(decks.map((d) => [d.id, d]))
  const cardById = new Map(cards.map((c) => [c.id, c]))
  const today = studyDay(clock())
  const done = new Map<string, DoneToday>()
  const dayStart = clock() - 2 * 86_400_000
  for (const r of await db.revlog.where('id').above(dayStart).toArray()) {
    if (studyDay(r.id) !== today) continue
    const deckId = cardById.get(r.cardId)?.deckId
    if (!deckId) continue
    const d = done.get(deckId) ?? { newDone: 0, revDone: 0 }
    if (r.kind === 'learn' && r.lastIvl === 0) d.newDone++
    else if (r.kind === 'review') d.revDone++
    done.set(deckId, d)
  }
  let lastLogId = 0
  let last: { before: Card; logId: number } | null = null
  let busy = false
  // baralho filtrado: seleção feita uma vez no início da sessão, como no Anki
  const answered = new Set<string>()
  let pool: Card[] | null = null
  if (scope.kind === 'filter') {
    const f = await db.filteredDecks.get(scope.filterId)
    const notetypes = await db.notetypes.toArray()
    pool = f ? filterPool({ cards, notes: noteMap, decks: new Map(deckById), notetypes: new Map(notetypes.map((n) => [n.id, n])) }, f, clock()) : []
  }

  const session: Session = {
    scope, current: null, counts: { new: 0, learning: 0, review: 0 }, doneInSession: 0,
    get canUndo() { return last !== null },
    async answer(ease, timeMs = 0) {
      const cur = session.current
      if (!cur || busy) return
      busy = true
      try {
      const now = Math.max(clock(), lastLogId + 1)
      lastLogId = now
      const cfg = configs.get(deckById.get(cur.deckId)?.configId ?? '') ?? fallbackCfg
      const { card, log } = answerCard(cur, ease, cfg, now)
      log.timeMs = Math.max(0, Math.min(60_000, Math.round(timeMs)))
      await db.transaction('rw', db.cards, db.revlog, db.outbox, async () => {
        await putInTx('cards', [card])
        await db.revlog.add(log)
        await enqueue('revlog', [log.id])
      })
      notifyLocalChange()
      const idx = cards.findIndex((c) => c.id === card.id)
      cards[idx] = card
      cardById.set(card.id, card)
      const d = done.get(card.deckId) ?? { newDone: 0, revDone: 0 }
      if (cur.state === 'new') d.newDone++
      else if (cur.state === 'review') d.revDone++
      done.set(card.deckId, d)
      session.doneInSession++
      answered.add(card.id)
      last = { before: cur, logId: log.id }
      recompute()
      } finally { busy = false }
    },
    async undo() {
      const u = last
      if (!u || busy) return false
      busy = true
      try {
      last = null
      const restored: Card = { ...u.before, mtime: Math.max(clock(), (u.before.mtime ?? 0) + 1) }
      await db.transaction('rw', db.cards, db.revlog, db.outbox, async () => {
        await putInTx('cards', [restored])
        await db.revlog.delete(u.logId)
        await enqueue('revlog', [u.logId])
      })
      notifyLocalChange()
      const idx = cards.findIndex((c) => c.id === restored.id)
      if (idx >= 0) cards[idx] = restored
      else cards.push(restored)
      cardById.set(restored.id, restored)
      const d = done.get(restored.deckId)
      if (d) {
        if (u.before.state === 'new') d.newDone = Math.max(0, d.newDone - 1)
        else if (u.before.state === 'review') d.revDone = Math.max(0, d.revDone - 1)
      }
      session.doneInSession = Math.max(0, session.doneInSession - 1)
      answered.delete(restored.id)
      recompute()
      session.current = restored
      return true
      } finally { busy = false }
    },
    updateCard(card) {
      const idx = cards.findIndex((c) => c.id === card.id)
      if (idx >= 0) cards[idx] = card
      else cards.push(card)
      cardById.set(card.id, card)
      recompute()
    },
    updateNote(note) {
      noteMap.set(note.id, note)
      recompute()
    },
    removeCards(ids) {
      if (last && ids.includes(last.before.id)) last = null
      for (const id of ids) {
        const idx = cards.findIndex((c) => c.id === id)
        if (idx >= 0) cards.splice(idx, 1)
        cardById.delete(id)
      }
      recompute()
    },
  }
  const recompute = () => {
    const now = clock()
    const q = pool ? buildFilteredQueue(pool, cardById, answered, now) : buildQueue(cards, noteMap, decks, configs, scope, studyDay(now), now, done)
    session.current = q.next
    session.counts = q.counts
  }
  recompute()
  return session
}

/** Define a retenção desejada em todas as opções de baralho. Só afeta os próximos agendamentos. */
export async function setDesiredRetention(r: number): Promise<void> {
  await db.transaction('rw', db.deckConfigs, db.outbox, async () => {
    const all = await db.deckConfigs.toArray()
    await putInTx('deckConfigs', all.map((c) => ({ ...c, desiredRetention: r })))
  })
  notifyLocalChange()
}
