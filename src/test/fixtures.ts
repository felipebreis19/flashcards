import type { Card, Deck, DeckConfig, Note } from '../core/model'

export const cfg: DeckConfig = { id: 'cfg', learnSteps: [1, 10], relearnSteps: [10], newPerDay: 20, reviewsPerDay: 200, graduatingIvl: 1, easyIvl: 4,
  startingEase: 2.5, easyBonus: 1.3, hardFactor: 1.2, ivlFactor: 1, maxIvl: 36500, lapseMult: 0, minLapseIvl: 1, leechThreshold: 8,
  fsrsParams: [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542], desiredRetention: 0.9 }

export function card(id: string, over: Partial<Card> = {}): Card {
  return { id, noteId: 'n-' + id, ord: 0, deckId: 'go', state: 'new', suspended: false, buried: false, dueDay: null, dueAt: null,
    newPosition: 1, ivl: 0, ease: 2500, reps: 0, lapses: 0, stepIndex: 0, flag: 0, mtime: 0, stability: null, difficulty: null, lastReview: null, ...over }
}
export function note(id: string, tags: string[] = [], over: Partial<Note> = {}): Note {
  return { id, notetypeId: 'basic', fields: ['frente', 'verso'], tags, claudeSeal: false, comment: '', mtime: 0, ...over }
}
export const decks: Deck[] = [
  { id: 'root', name: 'Cards do Sucesso', configId: 'cfg' },
  { id: 'go', name: 'Cards do Sucesso::3 GO', configId: 'cfg' },
  { id: 'cm', name: 'Cards do Sucesso::1 CM', configId: 'cfg' },
]
