import { answerCard } from './sm2'
import type { Card, DeckConfig } from './model'

const cfg: DeckConfig = { id: 'c', learnSteps: [1, 10], relearnSteps: [10], newPerDay: 20, reviewsPerDay: 200, graduatingIvl: 1, easyIvl: 4,
  startingEase: 2.5, easyBonus: 1.3, hardFactor: 1.2, ivlFactor: 1, maxIvl: 36500, lapseMult: 0, minLapseIvl: 1, leechThreshold: 8, fsrsParams: [], desiredRetention: 0.9 }
const now = new Date('2026-12-02T12:00:00-03:00').getTime()
const noFuzz = (x: number) => x
const base: Card = { id: 'c1', noteId: 'n1', ord: 0, deckId: 'd', state: 'new', suspended: false, buried: false, dueDay: null, dueAt: null,
  newPosition: 1, ivl: 0, ease: 0, reps: 0, lapses: 0, stepIndex: 0, flag: 0, mtime: 0, stability: null, difficulty: null, lastReview: null }
// hoje = studyDay(now); review vencido hoje: dueDay = hoje
import { studyDay } from './days'
const today = studyDay(now)
const review = (ivl: number, late = 0): Card => ({ ...base, state: 'review', ivl, ease: 2500, dueDay: today - late, newPosition: null, reps: 5 })

test('novo + Bom vai para o passo de 10 min', () => {
  const { card } = answerCard(base, 3, cfg, now, noFuzz)
  expect(card.state).toBe('learning')
  expect(card.stepIndex).toBe(1)
  expect(card.dueAt).toBe(now + 10 * 60_000)
})
test('novo + De novo fica no passo de 1 min', () => {
  const { card } = answerCard(base, 1, cfg, now, noFuzz)
  expect(card.dueAt).toBe(now + 60_000)
})
test('learning no último passo + Bom gradua com 1 dia', () => {
  const { card } = answerCard({ ...base, state: 'learning', stepIndex: 1, ease: 2500 }, 3, cfg, now, noFuzz)
  expect(card.state).toBe('review')
  expect(card.ivl).toBe(1)
  expect(card.dueDay).toBe(today + 1)
  expect(card.ease).toBe(2500)
})
test('novo + Fácil gradua com 4 dias', () => {
  const { card } = answerCard(base, 4, cfg, now, noFuzz)
  expect(card.state).toBe('review')
  expect(card.ivl).toBe(4)
})
test('review ivl 10 ease 2500 no dia: Difícil 12, Bom 25, Fácil 33', () => {
  expect(answerCard(review(10), 2, cfg, now, noFuzz).card.ivl).toBe(12)
  expect(answerCard(review(10), 3, cfg, now, noFuzz).card.ivl).toBe(25)
  expect(answerCard(review(10), 4, cfg, now, noFuzz).card.ivl).toBe(33)
})
test('review com 4 dias de atraso: Bom = (10+2)*2.5 = 30', () => {
  expect(answerCard(review(10, 4), 3, cfg, now, noFuzz).card.ivl).toBe(30)
})
test('Difícil e Fácil ajustam a facilidade', () => {
  expect(answerCard(review(10), 2, cfg, now, noFuzz).card.ease).toBe(2350)
  expect(answerCard(review(10), 4, cfg, now, noFuzz).card.ease).toBe(2650)
})
test('De novo em review: relearning, lapses+1, ease 2300, ivl 1', () => {
  const { card } = answerCard(review(10), 1, cfg, now, noFuzz)
  expect(card.state).toBe('relearning')
  expect(card.lapses).toBe(1)
  expect(card.ease).toBe(2300)
  expect(card.ivl).toBe(1)
  expect(card.dueAt).toBe(now + 10 * 60_000)
})
test('relearning + Bom volta a review com o intervalo do lapso', () => {
  const { card } = answerCard({ ...review(1), state: 'relearning', stepIndex: 0, ease: 2300 }, 3, cfg, now, noFuzz)
  expect(card.state).toBe('review')
  expect(card.dueDay).toBe(today + 1)
})
test('ease nunca fica abaixo de 1300', () => {
  expect(answerCard({ ...review(10), ease: 1400 }, 1, cfg, now, noFuzz).card.ease).toBe(1300)
})
test('intervalo limitado ao máximo', () => {
  expect(answerCard(review(30000), 4, { ...cfg, maxIvl: 36500 }, now, noFuzz).card.ivl).toBe(36500)
})
test('revlog registra ease, ivl, lastIvl e kind', () => {
  const { log } = answerCard(review(10), 3, cfg, now, noFuzz)
  expect(log).toMatchObject({ id: now, cardId: 'c1', ease: 3, ivl: 25, lastIvl: 10, ease_factor: 2500, kind: 'review' })
})
test('fuzz padrão segue a faixa do Anki (250 → 236..264)', () => {
  for (let i = 0; i < 50; i++) {
    const ivl = answerCard(review(100), 3, cfg, now).card.ivl
    expect(ivl).toBeGreaterThanOrEqual(236)
    expect(ivl).toBeLessThanOrEqual(264)
  }
})
