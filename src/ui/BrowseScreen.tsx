import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { FlagMark } from './FlagMark'
import './browse.css'
import './study.css'
import { loadCollection } from '../data/browse'
import { buildTree, type TreeNode } from '../core/tree'
import {
  answerText, cardTypeName, noteSearchText, SEARCH_ALL, type SearchIn, dueKey, dueLabel, plainText, FLAG_COLORS, FLAG_NAMES, searchCards, sortField,
  type Collection, type Filters, type StateFilter,
} from '../core/search'
import { COLUMNS, DEFAULTS, MAX_COLUMNS, toggleColumn, type Layout, loadColumns, loadSearchIn, saveColumns, saveSearchIn, type ColumnId } from './browseColumns'
import { NoteEditor } from './NoteEditor'
import { linkHost, safeLink } from '../core/link'
import { StarMark } from './StarMark'
import type { Card, Note } from '../core/model'
import { useBack } from './back'

const STATES: { v: StateFilter; label: string }[] = [
  { v: 'new', label: 'Novo' }, { v: 'learning', label: 'Aprendendo' }, { v: 'review', label: 'Revisão' }, { v: 'suspended', label: 'Suspenso' },
]
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })
const ROW_H = 40

/* ---------- barra lateral ---------- */

function TreeItems({ nodes, active, onPick, depth = 0 }: { nodes: TreeNode[]; active?: string; onPick: (p: string) => void; depth?: number }) {
  return <ul className="side-tree">{nodes.map((n) => <TreeItem key={n.path} node={n} active={active} onPick={onPick} depth={depth} />)}</ul>
}
function TreeItem({ node, active, onPick, depth }: { node: TreeNode; active?: string; onPick: (p: string) => void; depth: number }) {
  const [open, setOpen] = useState(!!active && active.startsWith(node.path + '::'))
  return (
    <li>
      <div className="side-row">
        {node.children.length
          ? <button className="chev" onClick={() => setOpen((o) => !o)} aria-label={open ? `Recolher ${node.name}` : `Expandir ${node.name}`}>{open ? '▾' : '▸'}</button>
          : <span className="chev" />}
        <button className={'side-item' + (active === node.path ? ' on' : '')} onClick={() => onPick(node.path)} aria-pressed={active === node.path}>{node.name}</button>
      </div>
      {open && node.children.length > 0 && <TreeItems nodes={node.children} active={active} onPick={onPick} depth={depth + 1} />}
    </li>
  )
}

function Section({ title, children, start = true }: { title: string; children: ReactNode; start?: boolean }) {
  const [open, setOpen] = useState(start)
  return (
    <section className="side-sec">
      <button className="side-title" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? '▾' : '▸'} {title}</button>
      {open && children}
    </section>
  )
}

function Sidebar({ col, filters, set }: { col: Collection; filters: Filters; set: (f: Filters) => void }) {
  const trees = useMemo(() => {
    const tags = new Set<string>()
    col.notes.forEach((n) => n.tags.forEach((t) => tags.add(t)))
    return { decks: buildTree([...col.decks.values()].map((d) => d.name)), tags: buildTree([...tags]) }
  }, [col])
  const toggle = <K extends keyof Filters>(k: K, v: Filters[K]) => set({ ...filters, [k]: filters[k] === v ? undefined : v })
  const item = (on: boolean, label: ReactNode, onClick: () => void, key: string) => (
    <button key={key} className={'side-item flat' + (on ? ' on' : '')} aria-pressed={on} onClick={onClick}>{label}</button>
  )
  return (
    <nav className="sidebar" aria-label="Filtros">
      {item(filters.flag === 1, <><StarMark decorative />Importantes</>, () => toggle('flag', 1), 'importantes')}
      <Section title="Bandeiras">
        {[1, 2, 3, 4, 5, 6, 7].map((f) => item(filters.flag === f,
          <><FlagMark color={FLAG_COLORS[f]} />{FLAG_NAMES[f]}</>, () => toggle('flag', f), 'f' + f))}
      </Section>
      <Section title="Estado do cartão">
        {STATES.map((s) => item(filters.state === s.v, s.label, () => toggle('state', s.v), s.v))}
      </Section>
      <Section title="Baralhos">
        <TreeItems nodes={trees.decks} active={filters.deck} onPick={(p) => toggle('deck', p)} />
      </Section>
      <Section title="Tipos de nota" start={false}>
        {[...col.notetypes.values()].map((nt) => item(filters.notetypeId === nt.id, nt.name, () => toggle('notetypeId', nt.id), nt.id))}
      </Section>
      <Section title="Tags">
        <TreeItems nodes={trees.tags} active={filters.tag} onPick={(p) => toggle('tag', p)} />
      </Section>
    </nav>
  )
}

/* ---------- lista ---------- */

interface Row { card: Card; v: Partial<Record<ColumnId, string>>; dueKey: number }

function ColumnPicker({ cols, setCols, layout }: { cols: ColumnId[]; setCols: (c: ColumnId[]) => void; layout: Layout }) {
  const [open, setOpen] = useState(false)
  const max = MAX_COLUMNS[layout]
  return (
    <span className="col-picker">
      <button className="pill-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>Colunas</button>
      {open && (
        <div className="col-menu" role="group" aria-label="Escolher colunas">
          {layout === 'narrow' && <span className="mute">No celular: até {max} colunas</span>}
          {COLUMNS.map((c) => {
            const on = cols.includes(c.id)
            return (
              <label key={c.id} className="check">
                <input type="checkbox" checked={on} disabled={on && cols.length === 1}
                  onChange={() => setCols(toggleColumn(cols, c.id, max))} />
                {c.label}
              </label>
            )
          })}
          <button className="pill-btn" onClick={() => setCols([...DEFAULTS[layout]])}>Padrão</button>
        </div>
      )}
    </span>
  )
}

function ResultList({ rows, cols, selected, onSelect, sort, setSort }: {
  rows: Row[]; cols: ColumnId[]; selected: string | null; onSelect: (id: string) => void
  sort: { col: ColumnId; asc: boolean }; setSort: (s: { col: ColumnId; asc: boolean }) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [scroll, setScroll] = useState(0)
  const [height, setHeight] = useState(800)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setHeight(el.clientHeight || 800))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const defs = cols.map((id) => COLUMNS.find((c) => c.id === id)!)
  const grid = { gridTemplateColumns: defs.map((d) => d.width).join(' ') }
  const first = Math.max(0, Math.floor(scroll / ROW_H) - 10)
  const last = Math.min(rows.length, Math.ceil((scroll + height) / ROW_H) + 10)
  const move = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const i = rows.findIndex((r) => r.card.id === selected)
    const j = Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))
    if (rows[j]) {
      onSelect(rows[j].card.id)
      const el = box.current
      if (el && (j * ROW_H < el.scrollTop || (j + 1) * ROW_H > el.scrollTop + el.clientHeight)) el.scrollTop = j * ROW_H - el.clientHeight / 2
    }
  }
  return (
    <div className="results" role="grid" aria-label="Cartões encontrados" aria-rowcount={rows.length} data-cols={cols.length}>
      <div className="results-head" role="row" style={grid}>
        {defs.map((d) => (
          <button key={d.id} role="columnheader" className={'col-' + d.id} onClick={() => setSort({ col: d.id, asc: sort.col === d.id ? !sort.asc : true })}
            aria-sort={sort.col === d.id ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
            {d.label}{sort.col === d.id ? (sort.asc ? ' ▴' : ' ▾') : ''}
          </button>
        ))}
      </div>
      <div className="results-body" ref={box} tabIndex={0} onKeyDown={move} onScroll={(e) => setScroll(e.currentTarget.scrollTop)}>
        <div style={{ height: rows.length * ROW_H, position: 'relative' }}>
          {rows.slice(first, last).map((r, k) => (
            <div key={r.card.id} role="row" aria-selected={r.card.id === selected}
              className={'result' + (r.card.id === selected ? ' sel' : '') + (r.card.suspended ? ' susp' : '')}
              style={{ ...grid, top: (first + k) * ROW_H, height: ROW_H, ['--flag' as string]: r.card.flag ? FLAG_COLORS[r.card.flag] : 'transparent' }}
              onClick={() => onSelect(r.card.id)}>
              {defs.map((d, i) => <span key={d.id} className={'col-' + d.id + (i === 0 ? ' main' : '')} role="gridcell">{i === 0 && r.card.flag === 1 && <StarMark />}{r.v[d.id]}</span>)}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------- editor ---------- */

/* ---------- tela ---------- */

const NARROW = '(max-width: 759px)'
/** Celular (uma coluna por vez) ou tela larga: cada um guarda a sua escolha de colunas. */
function useLayout(): Layout {
  const [q] = useState(() => (typeof matchMedia === 'function' ? matchMedia(NARROW) : null))
  const [narrow, setNarrow] = useState(!!q?.matches)
  useEffect(() => {
    if (!q) return
    const on = () => setNarrow(q.matches)
    q.addEventListener?.('change', on)
    return () => q.removeEventListener?.('change', on)
  }, [q])
  return narrow ? 'narrow' : 'wide'
}

export function BrowseScreen({ onBack, version = 0 }: { onBack: () => void; version?: number }) {
  const [col, setCol] = useState<Collection | null>(null)
  const [query, setQuery] = useState('')
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<Filters>({})
  const [sort, setSort] = useState<{ col: ColumnId; asc: boolean }>({ col: 'question', asc: true })
  const layout = useLayout()
  const [colsBy, setColsBy] = useState<Record<Layout, ColumnId[]>>(() => ({ wide: loadColumns('wide'), narrow: loadColumns('narrow') }))
  const cols = colsBy[layout]
  const setCols = (c: ColumnId[]) => { setColsBy((m) => ({ ...m, [layout]: c })); saveColumns(c, layout) }
  const [selected, setSelected] = useState<string | null>(null)
  const [pane, setPane] = useState<'list' | 'editor' | 'filters'>('list')
  const [where, setWhereState] = useState<SearchIn>(loadSearchIn)
  const setWhere = (w: SearchIn) => { setWhereState(w); saveSearchIn(w) }
  // no celular, o voltar sai do editor (ou dos filtros) e volta para a lista
  useBack(layout === 'narrow' && pane !== 'list', () => setPane('list'))

  useEffect(() => { loadCollection().then(setCol) }, [version])
  useEffect(() => { const t = window.setTimeout(() => setQ(query), 150); return () => window.clearTimeout(t) }, [query])

  const rows = useMemo<Row[]>(() => {
    if (!col) return []
    const want = new Set<ColumnId>([...cols, sort.col])
    const found = searchCards(col, q, filters, (n) => noteSearchText(n, col.notetypes.get(n.notetypeId), where))
    const rs = found.map((c): Row => {
      const n = col.notes.get(c.noteId)!
      const nt = col.notetypes.get(n.notetypeId)
      const v: Row['v'] = {}
      for (const id of want) {
        switch (id) {
          case 'question': v.question = sortField(n, nt); break
          case 'answer': v.answer = answerText(c, n, nt); break
          case 'comment': v.comment = plainText(n.comment); break
          case 'link': v.link = n.link ? linkHost(safeLink(n.link)) || n.link : ''; break
          case 'tags': v.tags = n.tags.map((t) => t.split('::').pop()!.replace(/_/g, ' ')).join(', '); break
          case 'type': v.type = cardTypeName(c, nt); break
          case 'due': v.due = dueLabel(c); break
          case 'deck': { const d = col.decks.get(c.deckId)?.name ?? ''; v.deck = d.split('::').pop() ?? d; break }
          case 'notetype': v.notetype = nt?.name ?? ''; break
          case 'interval': v.interval = c.state === 'new' ? '' : `${c.ivl} d`; break
          case 'lapses': v.lapses = String(c.lapses); break
        }
      }
      return { card: c, v, dueKey: dueKey(c) }
    })
    const dir = sort.asc ? 1 : -1
    const num = (r: Row) => sort.col === 'due' ? r.dueKey : sort.col === 'interval' ? r.card.ivl : r.card.lapses
    const numeric = COLUMNS.find((c) => c.id === sort.col)?.numeric
    rs.sort((a, b) => dir * (numeric ? num(a) - num(b) : collator.compare(a.v[sort.col] ?? '', b.v[sort.col] ?? '')))
    return rs
  }, [col, q, filters, sort, cols, where])

  const allTags = useMemo(() => {
    const s = new Set<string>()
    col?.notes.forEach((n) => n.tags.forEach((t) => s.add(t)))
    return [...s].sort(collator.compare)
  }, [col])

  const onNote = useCallback((n: Note, newCards: Card[], removed: string[] = []) => setCol((c) => c && ({
    ...c, notes: new Map(c.notes).set(n.id, n),
    cards: [...(removed.length ? c.cards.filter((x) => !removed.includes(x.id)) : c.cards), ...newCards],
  })), [])
  const onCards = useCallback((changed: Card[]) => setCol((c) => {
    if (!c) return c
    const m = new Map(changed.map((x) => [x.id, x]))
    return { ...c, cards: c.cards.map((x) => m.get(x.id) ?? x) }
  }), [])
  const onDeleted = useCallback((noteId: string, ids: string[]) => {
    setCol((c) => {
      if (!c) return c
      const gone = new Set(ids)
      const notes = new Map(c.notes); notes.delete(noteId)
      return { ...c, notes, cards: c.cards.filter((x) => !gone.has(x.id)) }
    })
    setSelected(null); setPane('list')
  }, [])

  const card = col && selected ? col.cards.find((c) => c.id === selected) : undefined
  const chips: { label: string; clear: () => void }[] = []
  if (filters.flag) chips.push({ label: filters.flag === 1 ? '★ Importantes' : `Bandeira ${FLAG_NAMES[filters.flag]}`, clear: () => setFilters({ ...filters, flag: undefined }) })
  if (filters.state) chips.push({ label: STATES.find((s) => s.v === filters.state)!.label, clear: () => setFilters({ ...filters, state: undefined }) })
  if (filters.deck) chips.push({ label: filters.deck.split('::').pop()!, clear: () => setFilters({ ...filters, deck: undefined }) })
  if (filters.notetypeId) chips.push({ label: col?.notetypes.get(filters.notetypeId)?.name ?? 'Tipo', clear: () => setFilters({ ...filters, notetypeId: undefined }) })
  if (filters.tag) chips.push({ label: filters.tag.split('::').pop()!.replace(/_/g, ' '), clear: () => setFilters({ ...filters, tag: undefined }) })

  return (
    <div className="browse" data-pane={pane}>
      <header className="browse-head">
        <button className="back" onClick={onBack}>‹ Baralhos</button>
        <h1>Procurar</h1>
        <input className="search" type="search" placeholder="hartmann, tag:CIR, is:new…" aria-label="Procurar cartões"
          value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        <button className="pill-btn filters-btn" onClick={() => setPane(pane === 'filters' ? 'list' : 'filters')} aria-expanded={pane === 'filters'}>
          Filtros{chips.length ? ` (${chips.length})` : ''}
        </button>
        <ColumnPicker key={layout} cols={cols} setCols={setCols} layout={layout} />
        <span className="count">{col ? `${rows.length} ${rows.length === 1 ? 'card' : 'cards'}` : ''}</span>
      </header>
      <div className="search-in" role="group" aria-label="Procurar em">
        <span className="mute">Procurar em</span>
        {([['front', 'Frente'], ['back', 'Verso'], ['comment', 'Comentário']] as const).map(([k, label]) => (
          <button key={k} className={'seg-btn' + (where[k] ? ' on' : '')} aria-pressed={where[k]}
            onClick={() => { const w = { ...where, [k]: !where[k] }; setWhere(w.front || w.back || w.comment ? w : SEARCH_ALL) }}>{label}</button>
        ))}
      </div>
      {chips.length > 0 && (
        <div className="chips">{chips.map((c) => <button key={c.label} className="chip" onClick={c.clear} aria-label={`Tirar filtro ${c.label}`}>{c.label} ×</button>)}</div>
      )}
      {col && (
        <div className="browse-body">
          <div className="pane-filters"><Sidebar col={col} filters={filters} set={(f) => { setFilters(f); }} /></div>
          <div className="pane-list">
            <ResultList rows={rows} cols={cols} selected={selected} onSelect={(id) => { setSelected(id); setPane('editor') }} sort={sort} setSort={setSort} />
          </div>
          <div className="pane-editor">
            {card
              ? <NoteEditor key={card.noteId} card={card} col={col} allTags={allTags} onNote={onNote} onCards={onCards} onDeleted={onDeleted} onBack={() => setPane('list')} />
              : <div className="editor-empty">Escolha um card na lista para ver e editar.</div>}
          </div>
        </div>
      )}
    </div>
  )
}
