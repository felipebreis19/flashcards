import { useEffect, useMemo, useState, type ReactNode } from 'react'
import './home.css'
import { db } from '../data/db'
import { buildQueue, type Counts, type Scope } from '../core/queue'
import { buildTree, type TreeNode } from '../core/tree'
import { studyDay } from '../core/days'
import type { Card, Deck, DeckConfig, Note } from '../core/model'

interface Data { cards: Card[]; notes: Map<string, Note>; decks: Deck[]; configs: Map<string, DeckConfig> }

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

export function HomeScreen({ onStudy, onSettings, onStats, onBrowse, version = 0, badge }: {
  onStudy: (s: Scope) => void; onSettings: () => void; onStats?: () => void; onBrowse?: () => void
  /** muda quando chegam dados de outro aparelho: recarrega a coleção */
  version?: number
  badge?: ReactNode
}) {
  const [tab, setTab] = useState<'deck' | 'tag'>('deck')
  const [data, setData] = useState<Data | null>(null)

  useEffect(() => {
    Promise.all([db.cards.toArray(), db.notes.toArray(), db.decks.toArray(), db.deckConfigs.toArray()]).then(([cards, notes, decks, cfgs]) =>
      setData({ cards, notes: new Map(notes.map((n) => [n.id, n])), decks, configs: new Map(cfgs.map((c) => [c.id, c])) }))
  }, [version])

  const counts = useMemo(() => {
    if (!data) return () => ({ new: 0, learning: 0, review: 0 })
    const cache = new Map<string, Counts>()
    const now = Date.now(), today = studyDay(now)
    return (s: Scope) => {
      const key = s.kind + ':' + (s.kind === 'deck' ? s.deckName : s.tag)
      let c = cache.get(key)
      if (!c) { c = buildQueue(data.cards, data.notes, data.decks, data.configs, s, today, now, new Map()).counts; cache.set(key, c) }
      return c
    }
  }, [data])

  const trees = useMemo(() => {
    if (!data) return { deck: [], tag: [] }
    const tags = new Set<string>()
    data.notes.forEach((n) => n.tags.forEach((t) => tags.add(t)))
    return { deck: buildTree(data.decks.map((d) => d.name)), tag: buildTree([...tags]) }
  }, [data])

  if (!data) return <div className="home" />
  if (!data.cards.length) {
    return (
      <div className="home">{badge}<div className="empty">
        <p>Sua coleção ainda não está neste aparelho.</p>
        <button onClick={onSettings}>Importar coleção</button>
      </div></div>
    )
  }
  return (
    <div className="home">
      <div className="home-head">
        <h1>{tab === 'deck' ? 'Baralhos' : 'Tags'}</h1>
        <span style={{ display: 'flex', gap: 8 }}>
          {onBrowse && <button className="icon-btn" onClick={onBrowse} aria-label="Procurar">⌕</button>}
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
    </div>
  )
}
