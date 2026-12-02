import { default_w, fsrs, generatorParameters, State, type Card as FsrsCard, type FSRS, type Grade, type StepUnit } from 'ts-fsrs'
import { studyDay } from './days'
import type { Card, CardState, DeckConfig, Ease, RevlogEntry } from './model'

const DAY = 86_400_000
export const DEFAULT_FSRS_PARAMS: number[] = [...default_w]

const TO_FSRS: Record<CardState, State> = { new: State.New, learning: State.Learning, review: State.Review, relearning: State.Relearning }
const FROM_FSRS: Record<State, CardState> = { [State.New]: 'new', [State.Learning]: 'learning', [State.Review]: 'review', [State.Relearning]: 'relearning' }

const cache = new Map<string, FSRS>()
function schedulerFor(cfg: DeckConfig, fuzz: boolean): FSRS {
  const w = cfg.fsrsParams?.length === 21 ? cfg.fsrsParams : DEFAULT_FSRS_PARAMS
  const steps = (m: number[]) => m.map((x) => `${x}m` as StepUnit)
  const key = JSON.stringify([w, cfg.desiredRetention, cfg.learnSteps, cfg.relearnSteps, cfg.maxIvl, fuzz])
  let f = cache.get(key)
  if (!f) {
    f = fsrs(generatorParameters({
      w, request_retention: cfg.desiredRetention || 0.9, maximum_interval: cfg.maxIvl || 36500, enable_fuzz: fuzz,
      learning_steps: steps(cfg.learnSteps), relearning_steps: steps(cfg.relearnSteps),
    }))
    cache.set(key, f)
  }
  return f
}

/** Início (epoch ms) de um dia de estudo — inverso de studyDay. */
function dayStart(day: number, now: number, rolloverHour = 4): number {
  const offsetMin = new Date(now).getTimezoneOffset()
  return day * DAY + rolloverHour * 3_600_000 + offsetMin * 60_000
}

/**
 * O ts-fsrs conta dias pela data UTC. Deslocamos os instantes para que a data UTC de cada um
 * seja exatamente o nosso dia de estudo (fuso local + virada às 4h).
 */
function shiftFor(now: number, rolloverHour = 4): number {
  return new Date(now).getTimezoneOffset() * 60_000 + rolloverHour * 3_600_000
}

function toFsrs(card: Card, cfg: DeckConfig, now: number): FsrsCard {
  const shift = shiftFor(now)
  const w = cfg.fsrsParams?.length === 21 ? cfg.fsrsParams : DEFAULT_FSRS_PARAMS
  const isNew = card.state === 'new'
  const stability = card.stability ?? (card.state === 'review' ? Math.max(card.ivl, 0.1) : w[2])
  const difficulty = card.difficulty ?? 5
  const due = card.state === 'review' && card.dueDay !== null ? dayStart(card.dueDay, now) : card.dueAt ?? now
  const lastReview = card.lastReview ?? (card.state === 'review' && card.dueDay !== null ? dayStart(card.dueDay - card.ivl, now) : undefined)
  return {
    due: new Date(due - shift), stability: isNew ? 0 : stability, difficulty: isNew ? 0 : difficulty,
    elapsed_days: lastReview ? Math.max(0, studyDay(now) - studyDay(lastReview)) : 0,
    scheduled_days: card.state === 'review' ? card.ivl : 0,
    reps: card.reps, lapses: card.lapses, learning_steps: card.stepIndex,
    state: TO_FSRS[card.state], last_review: lastReview ? new Date(lastReview - shift) : undefined,
  }
}

export function answerCard(card: Card, ease: Ease, cfg: DeckConfig, now: number, opts: { fuzz?: boolean } = {}): { card: Card; log: RevlogEntry } {
  const f = schedulerFor(cfg, opts.fuzz ?? true)
  const shift = shiftFor(now)
  const res = f.next(toFsrs(card, cfg, now), new Date(now - shift), ease as Grade)
  const r = res.card
  const state = FROM_FSRS[r.state]
  const today = studyDay(now)
  const next: Card = {
    ...card, state, reps: card.reps + 1, lapses: r.lapses, mtime: now, lastReview: now,
    stability: r.stability, difficulty: r.difficulty, stepIndex: r.learning_steps, newPosition: null,
  }
  if (state === 'review') {
    const ivl = Math.max(1, Math.round(r.scheduled_days))
    next.ivl = ivl; next.dueDay = today + ivl; next.dueAt = null
  } else {
    next.dueAt = r.due.getTime() + shift; next.dueDay = null
  }
  const kind: RevlogEntry['kind'] = card.state === 'review' ? 'review' : card.state === 'relearning' ? 'relearn' : 'learn'
  const log: RevlogEntry = {
    id: now, cardId: card.id, ease, kind, timeMs: 0, ease_factor: card.ease,
    ivl: state === 'review' ? next.ivl : -Math.round(((next.dueAt ?? now) - now) / 1000),
    lastIvl: card.state === 'review' ? card.ivl : card.state === 'new' ? 0
      : -60 * ((card.state === 'relearning' ? cfg.relearnSteps : cfg.learnSteps)[card.stepIndex] ?? 1),
  }
  return { card: next, log }
}
