import { studyDay } from './days'
import type { Card, DeckConfig, Ease, RevlogEntry } from './model'

const MIN_EASE = 1300
const MINUTE = 60_000

/** Fuzz do Anki: sem fuzz abaixo de 2,5 dias; ±15% até 7, ±10% até 20, ±5% acima. */
export function ankiFuzz(ivl: number, rand: () => number = Math.random): number {
  if (ivl < 2.5) return ivl
  let delta = 1 + 0.15 * (Math.min(ivl, 7) - 2.5)
  if (ivl > 7) delta += 0.1 * (Math.min(ivl, 20) - 7)
  if (ivl > 20) delta += 0.05 * (ivl - 20)
  const lo = Math.max(2, Math.round(ivl - delta))
  const hi = Math.round(ivl + delta)
  return lo + Math.floor(rand() * (hi - lo + 1))
}

function learningDelayMs(steps: number[], index: number, ease: Ease): number {
  const s = steps.length ? steps : [1]
  const cur = s[Math.min(index, s.length - 1)]
  if (ease === 2 && index === 0) {
    const hard = s.length > 1 ? (s[0] + s[1]) / 2 : Math.min(s[0] * 1.5, s[0] + 1440)
    return Math.round(hard * MINUTE)
  }
  return Math.round(cur * MINUTE)
}

export function answerCard(card: Card, ease: Ease, cfg: DeckConfig, now: number, fuzz: (ivl: number) => number = ankiFuzz): { card: Card; log: RevlogEntry } {
  const today = studyDay(now)
  const next: Card = { ...card, reps: card.reps + 1, mtime: now }
  const lastIvlForLog = card.state === 'review' ? card.ivl : card.state === 'new' ? 0 : -Math.round(learningDelayMs(card.state === 'relearning' ? cfg.relearnSteps : cfg.learnSteps, card.stepIndex, 3) / 1000)
  let kind: RevlogEntry['kind'] = card.state === 'review' ? 'review' : card.state === 'relearning' ? 'relearn' : 'learn'

  const toReview = (ivl: number) => {
    const capped = Math.max(1, Math.min(cfg.maxIvl, Math.round(ivl)))
    next.state = 'review'; next.ivl = capped; next.dueDay = today + capped; next.dueAt = null; next.stepIndex = 0
  }
  const toStep = (steps: number[], index: number, state: 'learning' | 'relearning', e: Ease) => {
    next.state = state; next.stepIndex = index; next.dueAt = now + learningDelayMs(steps, index, e); next.dueDay = null
  }

  if (card.state === 'new' || card.state === 'learning') {
    if (card.state === 'new') { next.ease = Math.round(cfg.startingEase * 1000); next.newPosition = null }
    const steps = cfg.learnSteps
    const idx = card.state === 'new' ? 0 : card.stepIndex
    if (ease === 1) toStep(steps, 0, 'learning', 1)
    else if (ease === 2) toStep(steps, idx, 'learning', card.state === 'new' || idx === 0 ? 2 : 3)
    else if (ease === 3) {
      const target = card.state === 'new' ? Math.min(1, steps.length) : idx + 1
      if (target < steps.length) toStep(steps, target, 'learning', 3)
      else toReview(cfg.graduatingIvl)
    } else toReview(cfg.easyIvl)
  } else if (card.state === 'relearning') {
    const steps = cfg.relearnSteps
    if (ease === 1) toStep(steps, 0, 'relearning', 1)
    else if (ease === 2) toStep(steps, card.stepIndex, 'relearning', card.stepIndex === 0 ? 2 : 3)
    else if (ease === 3) {
      if (card.stepIndex + 1 < steps.length) toStep(steps, card.stepIndex + 1, 'relearning', 3)
      else toReview(card.ivl)
    } else toReview(card.ivl + 1)
  } else {
    const ivl = card.ivl
    const late = Math.max(0, today - (card.dueDay ?? today))
    const e = card.ease / 1000
    const constrain = (x: number, min: number) => Math.min(cfg.maxIvl, Math.max(min, Math.round(fuzz(Math.round(x * cfg.ivlFactor)))))
    if (ease === 1) {
      next.lapses = card.lapses + 1
      next.ease = Math.max(MIN_EASE, card.ease - 200)
      const lapseIvl = Math.max(1, cfg.minLapseIvl, Math.round(ivl * cfg.lapseMult))
      next.ivl = lapseIvl
      if (cfg.relearnSteps.length) toStep(cfg.relearnSteps, 0, 'relearning', 1)
      else toReview(lapseIvl)
    } else {
      const hardMin = cfg.hardFactor > 1 ? ivl + 1 : 1
      const hard = constrain(ivl * cfg.hardFactor, hardMin)
      const good = constrain((ivl + late / 2) * e, hard + 1)
      const easy = constrain((ivl + late) * e * cfg.easyBonus, good + 1)
      if (ease === 2) { next.ease = Math.max(MIN_EASE, card.ease - 150); toReview(hard) }
      else if (ease === 3) toReview(good)
      else { next.ease = card.ease + 150; toReview(easy) }
    }
  }

  const ivlForLog = next.state === 'review' ? next.ivl : -Math.round(((next.dueAt ?? now) - now) / 1000)
  if (card.state === 'review' && ease === 1) kind = 'review'
  const log: RevlogEntry = { id: now, cardId: card.id, ease, ivl: ivlForLog, lastIvl: lastIvlForLog, ease_factor: next.ease, timeMs: 0, kind }
  return { card: next, log }
}
