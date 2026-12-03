export type NotetypeKind = 'basic' | 'cloze' | 'image-occlusion' | 'substitution'
export interface Template { name: string; front: string; back: string }
export interface Notetype {
  id: string; name: string; kind: NotetypeKind; fieldNames: string[]; templates: Template[]; css: string
  /** campo mostrado só no verso, abaixo da resposta (ex.: "Verso Extra") */
  extraFieldIndex?: number
}
export interface Note {
  id: string; notetypeId: string; fields: string[]; tags: string[]; claudeSeal: boolean; comment: string; mtime: number
  /** link da questão que originou o card (ex.: questão errada na Medway) */
  link?: string
}
export type CardState = 'new' | 'learning' | 'review' | 'relearning'
export type Flag = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7
export interface Card {
  id: string; noteId: string; ord: number; deckId: string
  state: CardState; suspended: boolean; buried: boolean
  /** dia de estudo (ver days.ts) para review */
  dueDay: number | null
  /** epoch ms para learning/relearning */
  dueAt: number | null
  newPosition: number | null
  ivl: number; ease: number; reps: number; lapses: number; stepIndex: number
  flag: Flag; mtime: number
  /** estado de memória do FSRS (null em card novo) */
  stability: number | null; difficulty: number | null
  /** epoch ms da última revisão */
  lastReview: number | null
}
export interface Deck { id: string; name: string; configId: string }
/** Baralho filtrado: busca salva (sintaxe da Procurar) com limite e ordem. Os cards continuam no baralho de origem. */
export type FilterSort = 'due' | 'random' | 'lapses' | 'added'
export interface FilteredDeck { id: string; name: string; query: string; cardLimit: number; sortBy: FilterSort; mtime: number }
export interface DeckConfig {
  id: string; learnSteps: number[]; relearnSteps: number[]; newPerDay: number; reviewsPerDay: number
  graduatingIvl: number; easyIvl: number; startingEase: number; easyBonus: number; hardFactor: number; ivlFactor: number
  maxIvl: number; lapseMult: number; minLapseIvl: number; leechThreshold: number
  /** 21 parâmetros do FSRS-6 */
  fsrsParams: number[]; desiredRetention: number
}
export type Ease = 1 | 2 | 3 | 4
export interface RevlogEntry {
  id: number; cardId: string; ease: Ease; ivl: number; lastIvl: number; ease_factor: number; timeMs: number
  kind: 'learn' | 'review' | 'relearn' | 'filtered' | 'manual'
}
