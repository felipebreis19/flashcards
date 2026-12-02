import { SEARCH_ALL, type SearchIn } from '../core/search'
export type ColumnId = 'question' | 'answer' | 'comment' | 'link' | 'tags' | 'type' | 'due' | 'deck' | 'notetype' | 'interval' | 'lapses'

export interface ColumnDef { id: ColumnId; label: string; width: string; numeric?: boolean }

/** Liga ou desliga uma coluna, mantendo a ordem padrão; no limite, a nova entra no lugar da última. */
export function toggleColumn(cols: ColumnId[], id: ColumnId, max: number): ColumnId[] {
  if (cols.includes(id)) return cols.length > 1 ? cols.filter((x) => x !== id) : cols
  const base = cols.length >= max ? cols.slice(0, max - 1) : cols
  return COLUMNS.map((c) => c.id).filter((x) => x === id || base.includes(x))
}

/** Todas as colunas possíveis, na ordem em que aparecem. */
export const COLUMNS: ColumnDef[] = [
  { id: 'question', label: 'Pergunta', width: 'minmax(0, 1fr)' },
  { id: 'answer', label: 'Resposta', width: 'minmax(0, 1fr)' },
  { id: 'comment', label: 'Comentário', width: 'minmax(0, 0.8fr)' },
  { id: 'link', label: 'Link', width: 'minmax(0, 0.5fr)' },
  { id: 'tags', label: 'Tags', width: 'minmax(0, 0.7fr)' },
  { id: 'type', label: 'Tipo', width: '72px' },
  { id: 'due', label: 'A revisar', width: '96px', numeric: true },
  { id: 'deck', label: 'Baralho', width: 'minmax(0, 0.55fr)' },
  { id: 'notetype', label: 'Tipo de nota', width: 'minmax(0, 0.5fr)' },
  { id: 'interval', label: 'Intervalo', width: '72px', numeric: true },
  { id: 'lapses', label: 'Esquecimentos', width: '60px', numeric: true },
]

export type Layout = 'wide' | 'narrow'
const KEY: Record<Layout, string> = { wide: 'fc.browseColumns', narrow: 'fc.browseColumnsCelular' }
export const DEFAULTS: Record<Layout, ColumnId[]> = { wide: ['question', 'type', 'due', 'deck'], narrow: ['question', 'due'] }
export const DEFAULT_COLUMNS = DEFAULTS.wide
/** No celular cabem no máximo 2 colunas. */
export const MAX_COLUMNS: Record<Layout, number> = { wide: 99, narrow: 2 }

export function loadColumns(layout: Layout = 'wide'): ColumnId[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY[layout]) ?? 'null') as unknown
    if (Array.isArray(raw)) {
      const ok = COLUMNS.map((c) => c.id).filter((id) => raw.includes(id))
      if (ok.length) return ok.slice(0, MAX_COLUMNS[layout])
    }
  } catch { /* valor inválido */ }
  return [...DEFAULTS[layout]]
}

export function saveColumns(cols: ColumnId[], layout: Layout = 'wide'): void {
  try { localStorage.setItem(KEY[layout], JSON.stringify(cols)) } catch { /* storage indisponível */ }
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
