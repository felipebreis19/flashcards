import { SEARCH_ALL, type SearchIn } from '../core/search'
export type ColumnId = 'question' | 'answer' | 'comment' | 'tags' | 'type' | 'due' | 'deck' | 'notetype' | 'interval' | 'lapses'

export interface ColumnDef { id: ColumnId; label: string; width: string; numeric?: boolean }

/** Todas as colunas possíveis, na ordem em que aparecem. */
export const COLUMNS: ColumnDef[] = [
  { id: 'question', label: 'Pergunta', width: 'minmax(0, 1fr)' },
  { id: 'answer', label: 'Resposta', width: 'minmax(0, 1fr)' },
  { id: 'comment', label: 'Comentário', width: 'minmax(0, 0.8fr)' },
  { id: 'tags', label: 'Tags', width: 'minmax(0, 0.7fr)' },
  { id: 'type', label: 'Tipo', width: '72px' },
  { id: 'due', label: 'A revisar', width: '96px', numeric: true },
  { id: 'deck', label: 'Baralho', width: 'minmax(0, 0.55fr)' },
  { id: 'notetype', label: 'Tipo de nota', width: 'minmax(0, 0.5fr)' },
  { id: 'interval', label: 'Intervalo', width: '72px', numeric: true },
  { id: 'lapses', label: 'Esquecimentos', width: '60px', numeric: true },
]

const KEY = 'fc.browseColumns'
export const DEFAULT_COLUMNS: ColumnId[] = ['question', 'type', 'due', 'deck']

export function loadColumns(): ColumnId[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown
    if (Array.isArray(raw)) {
      const ok = COLUMNS.map((c) => c.id).filter((id) => raw.includes(id))
      if (ok.length) return ok
    }
  } catch { /* valor inválido */ }
  return [...DEFAULT_COLUMNS]
}

export function saveColumns(cols: ColumnId[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(cols)) } catch { /* storage indisponível */ }
}

const COLLAPSED_KEY = 'fc.browseCollapsed'
/** Nomes dos campos que o Felipe deixou minimizados no editor (vale para todos os cards). */
export function loadCollapsed(): string[] {
  try { const v = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] } catch { return [] }
}
export function saveCollapsed(names: string[]): void {
  try { localStorage.setItem(COLLAPSED_KEY, JSON.stringify(names)) } catch { /* storage indisponível */ }
}

const SEARCH_IN_KEY = 'fc.browseSearchIn'
export function loadSearchIn(): SearchIn {
  try {
    const v = JSON.parse(localStorage.getItem(SEARCH_IN_KEY) ?? 'null') as Partial<SearchIn> | null
    if (v && (v.front || v.back || v.comment)) return { front: !!v.front, back: !!v.back, comment: !!v.comment }
  } catch { /* valor inválido */ }
  return { ...SEARCH_ALL }
}
export function saveSearchIn(w: SearchIn): void {
  try { localStorage.setItem(SEARCH_IN_KEY, JSON.stringify(w)) } catch { /* storage indisponível */ }
}
