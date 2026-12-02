import { answerCard } from './fsrs'
import { studyDay } from './days'
import { card, cfg } from '../test/fixtures'
import type { Card } from './model'

const now = new Date('2026-12-02T12:00:00-03:00').getTime()
const today = studyDay(now)
const DAY = 86_400_000
const opts = { fuzz: false }
const review = (over: Partial<Card> = {}): Card => card('c1', { state: 'review', ivl: 30, stability: 30, difficulty: 5, dueDay: today,
  lastReview: now - 30 * DAY, newPosition: null, reps: 5, ...over })

test('novo + Bom vai para o passo de 10 min; novo + De novo, 1 min', () => {
  const g = answerCard(card('n'), 3, cfg, now, opts).card
  expect(g.state).toBe('learning')
  expect(g.dueAt).toBe(now + 10 * 60_000)
  expect(answerCard(card('n'), 1, cfg, now, opts).card.dueAt).toBe(now + 60_000)
})

test('learning no último passo + Bom gradua para review', () => {
  const first = answerCard(card('n'), 3, cfg, now, opts).card
  const { card: c } = answerCard(first, 3, cfg, now + 10 * 60_000, opts)
  expect(c.state).toBe('review')
  expect(c.dueDay).toBe(today + c.ivl)
  expect(c.ivl).toBeGreaterThanOrEqual(1)
  expect(c.stability).toBeGreaterThan(0)
  expect(c.lastReview).toBe(now + 10 * 60_000)
})

test('review: Difícil < Bom < Fácil', () => {
  const [h, g, e] = ([2, 3, 4] as const).map((x) => answerCard(review(), x, cfg, now, opts).card.ivl)
  expect(h).toBeLessThan(g)
  expect(g).toBeLessThan(e)
  expect(g).toBeGreaterThan(30)
})

test('review + De novo: reaprendizado de 10 min, lapso e estabilidade menor', () => {
  const { card: c, log } = answerCard(review(), 1, cfg, now, opts)
  expect(c.state).toBe('relearning')
  expect(c.lapses).toBe(1)
  expect(c.stability!).toBeLessThan(30)
  expect(c.dueAt).toBe(now + 10 * 60_000)
  expect(log).toMatchObject({ ease: 1, kind: 'review', lastIvl: 30 })
})

test('reaprendizado + Bom volta a review com intervalo do modelo', () => {
  const lapsed = answerCard(review(), 1, cfg, now, opts).card
  const { card: c } = answerCard(lapsed, 3, cfg, now + 10 * 60_000, opts)
  expect(c.state).toBe('review')
  expect(c.ivl).toBeGreaterThanOrEqual(1)
})

test('retenção 0.95 agenda mais cedo que 0.9', () => {
  const a = answerCard(review(), 3, cfg, now, opts).card.ivl
  const b = answerCard(review(), 3, { ...cfg, desiredRetention: 0.95 }, now, opts).card.ivl
  expect(b).toBeLessThan(a)
})

test('review migrado sem estado de memória usa S = intervalo e D = 5', () => {
  const c = answerCard(review({ stability: null, difficulty: null }), 3, cfg, now, opts).card
  const ref = answerCard(review(), 3, cfg, now, opts).card
  expect(c.ivl).toBe(ref.ivl)
})

test('revisão atrasada usa os dias decorridos de verdade', () => {
  const late = answerCard(review({ dueDay: today - 10, lastReview: now - 40 * DAY }), 3, cfg, now, opts).card.ivl
  const onTime = answerCard(review(), 3, cfg, now, opts).card.ivl
  expect(late).toBeGreaterThan(onTime)
})

test('learning migrado continua do passo em que estava', () => {
  const c = answerCard(card('l', { state: 'learning', stepIndex: 1, dueAt: now, stability: 2, difficulty: 5, lastReview: now - 600_000 }), 3, cfg, now, opts).card
  expect(c.state).toBe('review')
})

test('sem parâmetros válidos usa os padrões do FSRS-6', () => {
  expect(() => answerCard(review(), 3, { ...cfg, fsrsParams: [] }, now, opts)).not.toThrow()
})

test('revlog de card em aprendizado não se confunde com card novo (lastIvl negativo)', () => {
  const first = answerCard(card('n'), 3, cfg, now, opts)
  expect(first.log.lastIvl).toBe(0)
  const second = answerCard(first.card, 1, cfg, now + 600_000, opts)
  expect(second.log.lastIvl).toBeLessThan(0)
})

test('revisão feita às 22h conta como do dia anterior (virada às 4h, não meia-noite UTC)', () => {
  const at = (iso: string) => new Date(iso).getTime()
  const answerAt = at('2026-12-02T10:00:00-03:00')
  const base = (last: number) => card('x', { state: 'review', ivl: 1, stability: 1.5, difficulty: 5, dueDay: studyDay(answerAt), lastReview: last, newPosition: null, reps: 3 })
  const tarde = answerCard(base(at('2026-12-01T18:00:00-03:00')), 3, cfg, answerAt, opts).card
  const noite = answerCard(base(at('2026-12-01T22:00:00-03:00')), 3, cfg, answerAt, opts).card
  expect(noite.ivl).toBe(tarde.ivl)
  expect(noite.stability).toBeCloseTo(tarde.stability!, 1)
})
