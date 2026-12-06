import { useEffect, useMemo, useState } from 'react'
import { FlagMark } from './FlagMark'
import { useBack } from './back'
import './browse.css'
import './add.css'
import { db } from '../data/db'
import { deleteFilteredDeck, saveFilteredDeck } from '../data/filtered'
import { filterPool, SORT_LABELS } from '../core/filtered'
import { fold, FLAG_COLORS, FLAG_NAMES, parseExpr, type Collection, type Expr, type Term } from '../core/search'
import type { FilteredDeck, FilterSort } from '../core/model'
import type { Scope } from '../core/queue'

type StateOpt = 'due' | 'new' | 'review' | 'learn'
const STATE_OPTS: { v: StateOpt; label: string }[] = [
  { v: 'due', label: 'Vencidos' }, { v: 'new', label: 'Novos' }, { v: 'review', label: 'Em revisão' }, { v: 'learn', label: 'Aprendendo' },
]
type ExtraOpt = 'has:link' | 'is:claude' | 'lapses:3'
const EXTRA_OPTS: { v: ExtraOpt; label: string }[] = [
  { v: 'has:link', label: 'Com link da questão' }, { v: 'is:claude', label: 'Criados pelo Claude' }, { v: 'lapses:3', label: 'Esquecidos 3+ vezes' },
]

/** Escolhas do formulário; viram a busca salva (e voltam dela ao editar). */
export interface FilterPicks { decks: string[]; tags: string[]; states: StateOpt[]; flags: number[]; extras: ExtraOpt[]; advanced: string }
const EMPTY: FilterPicks = { decks: [], tags: [], states: [], flags: [], extras: [], advanced: '' }

const q = (v: string) => `"${v.replace(/"/g, '')}"`
const group = (xs: string[]) => (xs.length === 1 ? xs[0] : `(${xs.join(' or ')})`)

export function composeQuery(p: FilterPicks): string {
  const parts: string[] = []
  if (p.decks.length) parts.push(group(p.decks.map((d) => `deck:${q(d)}`)))
  if (p.tags.length) parts.push(group(p.tags.map((t) => `tag:${q(t)}`)))
  if (p.states.length) parts.push(group(p.states.map((s) => `is:${s}`)))
  if (p.flags.length) parts.push(group(p.flags.map((f) => `flag:${f}`)))
  parts.push(...p.extras)
  if (p.advanced.trim()) parts.push(p.advanced.trim())
  return parts.join(' ')
}

function stringify(e: Expr): string {
  if (e.op === 'term') return `${e.term.kind === 'text' ? '' : e.term.kind + ':'}${/[\s()"]/.test(e.term.value) ? q(e.term.value) : e.term.value}`
  if (e.op === 'not') return '-' + (e.item.op === 'term' ? stringify(e.item) : `(${stringify(e.item)})`)
  const inner = e.items.map(stringify).join(e.op === 'or' ? ' or ' : ' ')
  return e.op === 'or' ? `(${inner})` : inner
}

/** Desfaz a busca em escolhas; o que não for reconhecido fica em "busca avançada". */
export function decomposeQuery(query: string): FilterPicks {
  const p: FilterPicks = { decks: [], tags: [], states: [], flags: [], extras: [], advanced: '' }
  const e = parseExpr(query)
  const items = e.op === 'and' ? e.items : [e]
  const rest: string[] = []
  for (const it of items) {
    const terms = it.op === 'term' ? [it.term] : it.op === 'or' && it.items.every((x) => x.op === 'term') ? it.items.map((x) => (x as { term: Term }).term) : null
    const kind = terms?.[0]?.kind
    const same = terms && terms.every((t) => t.kind === kind)
    if (same && kind === 'deck') { p.decks.push(...terms.map((t) => t.value)); continue }
    if (same && kind === 'tag') { p.tags.push(...terms.map((t) => t.value)); continue }
    if (same && kind === 'flag') { p.flags.push(...terms.map((t) => Number(t.value))); continue }
    if (same && kind === 'is' && terms.every((t) => STATE_OPTS.some((o) => o.v === t.value))) { p.states.push(...terms.map((t) => t.value as StateOpt)); continue }
    if (terms?.length === 1) {
      const s = `${terms[0].kind}:${terms[0].value}` as ExtraOpt
      if (EXTRA_OPTS.some((o) => o.v === s)) { p.extras.push(s); continue }
    }
    rest.push(stringify(it))
  }
  p.advanced = rest.join(' ')
  return p
}

/** Nome sugerido a partir das escolhas (usado se o campo Nome ficar vazio). */
function suggestName(p: FilterPicks): string {
  const bits = [
    ...p.decks.map((d) => d.split('::').pop()!.replace(/^[\d\s]+/, '').trim()),
    ...p.tags.map((t) => t.split('::').pop()!.replace(/_/g, ' ')),
    ...p.flags.map((f) => (f === 1 ? '★ Importantes' : `Bandeira ${FLAG_NAMES[f].toLowerCase()}`)),
    ...p.states.map((s) => STATE_OPTS.find((o) => o.v === s)!.label),
  ]
  return bits.slice(0, 3).join(' · ') || 'Filtrado'
}

/** Lista de seleção com busca e várias escolhas (baralhos, tags). */
function MultiPicker({ label, options, selected, onChange }: {
  label: string; options: { value: string; label: string; depth: number }[]; selected: string[]; onChange: (v: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [find, setFind] = useState('')
  const shown = useMemo(() => {
    const f = fold(find.trim())
    return f ? options.filter((o) => fold(o.value.replace(/_/g, ' ')).includes(f)) : options
  }, [options, find])
  const toggle = (v: string) => onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v])
  return (
    <div className="picker">
      <div className="picker-head">
        <span className="field-label">{label}</span>
        <button type="button" className="pill-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? 'Fechar lista' : selected.length ? 'Escolher mais' : 'Escolher'}
        </button>
      </div>
      {selected.length > 0 && (
        <div className="tags">
          {selected.map((v) => (
            <span key={v} className="tag-chip">{v.split('::').pop()!.replace(/_/g, ' ')}
              <button type="button" aria-label={`Tirar ${v}`} onClick={() => toggle(v)}>×</button>
            </span>
          ))}
        </div>
      )}
      {open && (
        <div className="picker-list">
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder={`Procurar ${label.toLowerCase()}…`} aria-label={`Procurar ${label.toLowerCase()}`} />
          <ul role="listbox" aria-multiselectable="true" aria-label={label}>
            {shown.map((o) => (
              <li key={o.value} style={{ paddingLeft: (find ? 0 : o.depth) * 14 }}>
                <label className="check">
                  <input type="checkbox" checked={selected.includes(o.value)} onChange={() => toggle(o.value)} />
                  <span>{find ? o.value.replace(/::/g, ' › ').replace(/_/g, ' ') : o.label}</span>
                </label>
              </li>
            ))}
            {!shown.length && <li className="hint">Nada encontrado.</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

function treeOptions(paths: string[]): { value: string; label: string; depth: number }[] {
  const all = new Set<string>()
  for (const p of paths) {
    const parts = p.split('::')
    for (let i = 1; i <= parts.length; i++) all.add(parts.slice(0, i).join('::'))
  }
  return [...all].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))
    .map((v) => ({ value: v, label: v.split('::').pop()!.replace(/_/g, ' '), depth: v.split('::').length - 1 }))
}

export function FilteredDeckForm({ col, initial, onSaved, onCancel }: {
  col: Collection; initial?: Partial<FilteredDeck>; onSaved: (f: FilteredDeck) => void; onCancel: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [picks, setPicks] = useState<FilterPicks>(() => (initial?.query ? decomposeQuery(initial.query) : EMPTY))
  const [limit, setLimit] = useState(initial?.cardLimit ?? 100)
  const [sortBy, setSortBy] = useState<FilterSort>(initial?.sortBy ?? 'due')
  const [showAdv, setShowAdv] = useState(!!picks.advanced)
  const [err, setErr] = useState('')
  const set = <K extends keyof FilterPicks>(k: K, v: FilterPicks[K]) => { setPicks((p) => ({ ...p, [k]: v })); setErr('') }
  const toggleIn = <K extends 'states' | 'flags' | 'extras'>(k: K, v: FilterPicks[K][number]) => {
    const cur = picks[k] as unknown[]
    set(k, (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]) as FilterPicks[K])
  }
  const query = composeQuery(picks)
  const deckOpts = useMemo(() => treeOptions([...col.decks.values()].map((d) => d.name)), [col])
  const tagOpts = useMemo(() => {
    const t = new Set<string>()
    col.notes.forEach((n) => n.tags.forEach((x) => t.add(x)))
    return treeOptions([...t])
  }, [col])
  const count = useMemo(() => (query ? filterPool(col, { id: '', name: '', query, cardLimit: 1e9, sortBy, mtime: 0 }).length : null), [col, query, sortBy])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!query) { setErr('Escolha pelo menos um baralho, tag, estado ou bandeira.'); return }
    try { onSaved(await saveFilteredDeck({ id: initial?.id, name: name.trim() || suggestName(picks), query, cardLimit: limit, sortBy })) } catch (x) { setErr((x as Error).message) }
  }
  const seg = (on: boolean, label: React.ReactNode, onClick: () => void, key: string) => (
    <button key={key} type="button" className={'seg-btn' + (on ? ' on' : '')} aria-pressed={on} onClick={onClick}>{label}</button>
  )
  return (
    <form className="new-deck filter-form" onSubmit={submit} aria-label={initial?.id ? 'Editar filtrado' : 'Novo filtrado'}>
      <label><span>Nome</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={suggestName(picks)} />
      </label>
      <MultiPicker label="Baralhos" options={deckOpts} selected={picks.decks} onChange={(v) => set('decks', v)} />
      <MultiPicker label="Tags" options={tagOpts} selected={picks.tags} onChange={(v) => set('tags', v)} />
      <div className="opt-group" role="group" aria-label="Estado">
        <span className="field-label">Estado</span>
        <div className="search-in">{STATE_OPTS.map((o) => seg(picks.states.includes(o.v), o.label, () => toggleIn('states', o.v), o.v))}</div>
      </div>
      <div className="opt-group" role="group" aria-label="Bandeiras">
        <span className="field-label">Bandeiras</span>
        <div className="search-in">
          {[1, 2, 3, 4, 5, 6, 7].map((f) => seg(picks.flags.includes(f),
            f === 1 ? '★ Importantes' : <><FlagMark color={FLAG_COLORS[f]} />{FLAG_NAMES[f]}</>, () => toggleIn('flags', f), 'f' + f))}
        </div>
      </div>
      <div className="opt-group" role="group" aria-label="Outros">
        <span className="field-label">Outros</span>
        <div className="search-in">{EXTRA_OPTS.map((o) => seg(picks.extras.includes(o.v), o.label, () => toggleIn('extras', o.v), o.v))}</div>
      </div>
      <p className="hint">Dentro de cada grupo vale qualquer um dos marcados; entre grupos, todos juntos (ex.: tag GO e ★ importantes).</p>
      {showAdv
        ? <label><span>Busca avançada (opcional)</span>
            <input value={picks.advanced} onChange={(e) => set('advanced', e.target.value)} placeholder="palavras do texto, -tag:X para excluir…" />
          </label>
        : <button type="button" className="link-btn" onClick={() => setShowAdv(true)}>+ Busca avançada</button>}
      <div className="add-pickers">
        <label><span>Quantos cards no máximo</span>
          <input type="number" min={1} max={9999} value={limit} onChange={(e) => setLimit(Number(e.target.value))} />
        </label>
        <label><span>Ordem</span>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as FilterSort)}>
            {(Object.keys(SORT_LABELS) as FilterSort[]).map((k) => <option key={k} value={k}>{SORT_LABELS[k]}</option>)}
          </select>
        </label>
      </div>
      {count !== null && <p className="hint" aria-live="polite">{count === 0 ? 'Nenhum card bate com essas escolhas.' : `${Math.min(count, limit)} de ${count} cards entram no filtrado.`}</p>}
      {err && <p className="form-err" role="alert">{err}</p>}
      <div className="row-btns">
        <button type="button" className="pill-btn" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="primary-btn">{initial?.id ? 'Salvar' : 'Criar filtrado'}</button>
      </div>
    </form>
  )
}

/** Lista de filtrados na tela inicial: tocar estuda; ⋯ edita ou apaga (com segundo toque). */
export function FilteredDeckList({ col, version, onStudy }: { col: Collection; version: number; onStudy: (s: Scope) => void }) {
  const [list, setList] = useState<FilteredDeck[]>([])
  const [reload, setReload] = useState(0)
  const [editing, setEditing] = useState<FilteredDeck | 'new' | null>(null)
  useBack(editing !== null, () => setEditing(null))
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  useEffect(() => { db.filteredDecks.toArray().then((l) => setList(l.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')))) }, [version, reload])
  const sizes = useMemo(() => new Map(list.map((f) => {
    const pool = filterPool(col, f)
    return [f.id, { n: pool.filter((c) => c.state === 'new').length, l: pool.filter((c) => c.state === 'learning' || c.state === 'relearning').length, r: pool.filter((c) => c.state === 'review').length }]
  })), [col, list])
  const num = (v: number, cls: string) => <span className={v ? cls : 'z'}>{v}</span>
  return (
    <section className="filtered" aria-label="Baralhos filtrados">
      <h2 className="sec-title">Filtrados</h2>
      {list.length > 0 && (
        <ul className="tree">
          {list.map((f) => {
            const c = sizes.get(f.id) ?? { n: 0, l: 0, r: 0 }
            return (
              <li key={f.id}>
                <div className="row">
                  <span className="chev filter-mark" aria-hidden="true">⌕</span>
                  <button className="name" onClick={() => onStudy({ kind: 'filter', filterId: f.id, name: f.name })} aria-label={`Estudar ${f.name}`}>{f.name}</button>
                  <span className="cnt">{num(c.n, 'n')}{num(c.l, 'l')}{num(c.r, 'r')}</span>
                  <button className="chev more" aria-label={`Opções de ${f.name}`} onClick={() => { setMenu(menu === f.id ? null : f.id); setConfirmDel(null) }}>⋯</button>
                </div>
                {menu === f.id && (
                  <div className="row-menu">
                    <button className="pill-btn" onClick={() => { setEditing(f); setMenu(null) }}>Editar</button>
                    {confirmDel === f.id
                      ? <button className="pill-btn danger-pill" onClick={async () => { await deleteFilteredDeck(f.id); setMenu(null); setConfirmDel(null); setReload((r) => r + 1) }}>Toque de novo para apagar</button>
                      : <button className="pill-btn" onClick={() => setConfirmDel(f.id)}>Apagar</button>}
                    <span className="hint">Apagar não mexe nos cards.</span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {editing
        ? <FilteredDeckForm col={col} initial={editing === 'new' ? undefined : editing} onCancel={() => setEditing(null)}
            onSaved={() => { setEditing(null); setReload((r) => r + 1) }} />
        : <div className="home-actions"><button className="pill-btn" onClick={() => setEditing('new')}>＋ Novo filtrado</button></div>}
    </section>
  )
}
