import { useEffect, useMemo, useState } from 'react'
import './add.css'
import { db } from '../data/db'
import { deleteFilteredDeck, saveFilteredDeck } from '../data/filtered'
import { filterPool, SORT_LABELS } from '../core/filtered'
import type { Collection } from '../core/search'
import type { FilteredDeck, FilterSort } from '../core/model'
import type { Scope } from '../core/queue'

/** Atalhos de busca para os filtrados mais comuns. */
const PRESETS: { label: string; query: string }[] = [
  { label: '★ Importantes', query: 'is:importante' },
  { label: 'Bandeira roxa', query: 'flag:7' },
  { label: 'Bandeira laranja', query: 'flag:2' },
  { label: 'Atrasados', query: 'is:review' },
  { label: 'Novos', query: 'is:new' },
]

export function FilteredDeckForm({ col, initial, onSaved, onCancel }: {
  col: Collection; initial?: Partial<FilteredDeck>; onSaved: (f: FilteredDeck) => void; onCancel: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [query, setQuery] = useState(initial?.query ?? '')
  const [limit, setLimit] = useState(initial?.cardLimit ?? 100)
  const [sortBy, setSortBy] = useState<FilterSort>(initial?.sortBy ?? 'due')
  const [err, setErr] = useState('')
  const count = useMemo(() => {
    if (!query.trim()) return null
    return filterPool(col, { id: '', name, query, cardLimit: 1e9, sortBy, mtime: 0 }).length
  }, [col, query, sortBy, name])
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try { onSaved(await saveFilteredDeck({ id: initial?.id, name, query, cardLimit: limit, sortBy })) } catch (x) { setErr((x as Error).message) }
  }
  return (
    <form className="new-deck" onSubmit={submit} aria-label={initial?.id ? 'Editar filtrado' : 'Novo filtrado'}>
      <label><span>Nome</span>
        <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setErr('') }} placeholder="Ex.: Importantes de GO" />
      </label>
      <label><span>Busca (a mesma da tela Procurar)</span>
        <input value={query} onChange={(e) => { setQuery(e.target.value); setErr('') }} placeholder="tag:GO is:importante" />
      </label>
      <div className="presets">
        {PRESETS.map((p) => (
          <button key={p.query} type="button" className="chip-btn" onClick={() => setQuery((q) => (q.includes(p.query) ? q : `${q} ${p.query}`.trim()))}>{p.label}</button>
        ))}
      </div>
      <p className="hint">Também vale: tag:CIR::Coloprocto, deck:"Cards do Sucesso::3 GO", flag:1 a 7, is:new, is:review, -tag:X para excluir, ou palavras do texto.</p>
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
      {count !== null && <p className="hint" aria-live="polite">{count === 0 ? 'Nenhum card bate com essa busca.' : `${Math.min(count, limit)} de ${count} cards que batem com a busca.`}</p>}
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
