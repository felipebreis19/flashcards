import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useBack } from './back'
import './home.css'
import { db } from '../data/db'
import { buildQueue, type Counts, type Scope } from '../core/queue'
import { buildTree, type TreeNode } from '../core/tree'
import { studyDay } from '../core/days'
import type { Card, Deck, DeckConfig, Note, Notetype } from '../core/model'
import { NewDeckForm } from './AddScreen'
import { FilteredDeckList } from './FilteredDecks'
import './add.css'

interface Data { cards: Card[]; notes: Map<string, Note>; decks: Deck[]; configs: Map<string, DeckConfig>; notetypes: Map<string, Notetype> }

function Row({ node, kind, counts, onStudy, depth = 0 }: { node: TreeNode; kind: 'deck' | 'tag'; counts: (s: Scope) => Counts; onStudy: (s: Scope) => void; depth?: number }) {
  const [open, setOpen] = useState(kind === 'deck' && depth === 0)
  const scope: Scope = kind === 'deck' ? { kind: 'deck', deckName: node.path } : { kind: 'tag', tag: node.path }
  const c = counts(scope)
  const num = (v: number, cls: string) => <span className={v ? cls : 'z'}>{v}</span>
  return (
    <li>
      <div className="row">
        {node.children.length
          ? <button className="chev" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Recolher' : 'Expandir'} aria-expanded={open}>{open ? '▾' : '▸'}</button>
          : <span className="chev" />}
        <button className="name" onClick={() => onStudy(scope)} aria-label={`Estudar ${node.name}`}>{node.name}</button>
        <span className="cnt">{num(c.new, 'n')}{num(c.learning, 'l')}{num(c.review, 'r')}</span>
      </div>
      {open && node.children.length > 0 && (
        <ul>{node.children.map((ch) => <Row key={ch.path} node={ch} kind={kind} counts={counts} onStudy={onStudy} depth={depth + 1} />)}</ul>
      )}
    </li>
  )
}

export function HomeScreen({ onStudy, onSettings, onStats, onBrowse, onAdd, account = 'signed-in', version = 0, badge }: {
  onStudy: (s: Scope) => void; onSettings: () => void; onStats?: () => void; onBrowse?: () => void; onAdd?: () => void
  /** conta neste aparelho: decide o que a tela vazia oferece */
  account?: 'signed-out' | 'syncing' | 'signed-in'
  /** muda quando chegam dados de outro aparelho: recarrega a coleção */
  version?: number
  badge?: ReactNode
}) {
  const [tab, setTab] = useState<'deck' | 'tag'>('deck')
  const [data, setData] = useState<Data | null>(null)
  const [newDeck, setNewDeck] = useState(false)
  useBack(newDeck, () => setNewDeck(false))
  const [reload, setReload] = useState(0)

  useEffect(() => {
    Promise.all([db.cards.toArray(), db.notes.toArray(), db.decks.toArray(), db.deckConfigs.toArray(), db.notetypes.toArray()]).then(([cards, notes, decks, cfgs, nts]) =>
      setData({ cards, notes: new Map(notes.map((n) => [n.id, n])), decks, configs: new Map(cfgs.map((c) => [c.id, c])), notetypes: new Map(nts.map((n) => [n.id, n])) }))
  }, [version, reload])

  const counts = useMemo(() => {
    if (!data) return () => ({ new: 0, learning: 0, review: 0 })
    const cache = new Map<string, Counts>()
    const now = Date.now(), today = studyDay(now)
    return (s: Scope) => {
      const key = s.kind + ':' + (s.kind === 'deck' ? s.deckName : s.kind === 'tag' ? s.tag : s.filterId)
      let c = cache.get(key)
      if (!c) { c = buildQueue(data.cards, data.notes, data.decks, data.configs, s, today, now, new Map()).counts; cache.set(key, c) }
      return c
    }
  }, [data])

  const col = useMemo(() => data && { cards: data.cards, notes: data.notes, decks: new Map(data.decks.map((d) => [d.id, d])), notetypes: data.notetypes }, [data])

  const trees = useMemo(() => {
    if (!data) return { deck: [], tag: [] }
    const tags = new Set<string>()
    data.notes.forEach((n) => n.tags.forEach((t) => tags.add(t)))
    return { deck: buildTree(data.decks.map((d) => d.name)), tag: buildTree([...tags]) }
  }, [data])

  if (!data || !col) return <div className="home" />
  if (!data.cards.length) {
    return (
      <div className="home">{badge}<div className="empty">
        {account === 'syncing'
          ? <p>Baixando sua coleção…</p>
          : account === 'signed-out'
            ? <><p>Entre na sua conta para baixar sua coleção neste aparelho.</p><button onClick={onSettings}>Entrar na sua conta</button></>
            : <><p>Sua coleção ainda não está neste aparelho.</p><button onClick={onSettings}>Importar do Anki</button></>}
      </div></div>
    )
  }
  return (
    <div className="home">
      <div className="home-head">
        <h1>{tab === 'deck' ? 'Baralhos' : 'Tags'}</h1>
        <span className="top-actions">
          {onBrowse && <button className="icon-btn" onClick={onBrowse} aria-label="Procurar">⌕</button>}
          {onAdd && <button className="icon-btn" onClick={onAdd} aria-label="Adicionar card">＋</button>}
          {onStats && <button className="icon-btn" onClick={onStats} aria-label="Estatísticas">▥</button>}
          <button className="icon-btn" onClick={onSettings} aria-label="Ajustes">⚙</button>
        </span>
      </div>
      {badge}
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'deck'} onClick={() => setTab('deck')}>Baralhos</button>
        <button role="tab" aria-selected={tab === 'tag'} onClick={() => setTab('tag')}>Tags</button>
      </div>
      <ul className="tree">
        {trees[tab].map((n) => <Row key={tab + n.path} node={n} kind={tab} counts={counts} onStudy={onStudy} />)}
      </ul>
      {tab === 'deck' && (newDeck
        ? <NewDeckForm decks={data.decks} onCancel={() => setNewDeck(false)} onCreated={() => { setNewDeck(false); setReload((r) => r + 1) }} />
        : <div className="home-actions">
            {onAdd && <button className="pill-btn" onClick={onAdd}>＋ Adicionar card</button>}
            <button className="pill-btn" onClick={() => setNewDeck(true)}>＋ Novo baralho</button>
          </div>)}
      <nav className="bottom-nav" aria-label="Navegação">
        {onBrowse && <button onClick={onBrowse}><NavIcon d="M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM20 20l-4-4" /><span>Procurar</span></button>}
        {onAdd && <button onClick={onAdd}><NavIcon d="M12 5v14M5 12h14" /><span>Adicionar</span></button>}
        {onStats && <button onClick={onStats}><NavIcon d="M5 20V10M10 20V4M15 20v-7M20 20v-11" /><span>Estatísticas</span></button>}
        <button onClick={onSettings}><NavIcon d="M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /><span>Ajustes</span></button>
      </nav>
      {tab === 'deck' && <FilteredDeckList col={col} version={version + reload} onStudy={onStudy} />}
    </div>
  )
}

function NavIcon({ d }: { d: string }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
}
