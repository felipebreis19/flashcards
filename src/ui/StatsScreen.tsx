import { useEffect, useMemo, useState } from 'react'
import { useBack } from './back'
import './home.css'
import './stats.css'
import { db } from '../data/db'
import { studyDay } from '../core/days'
import { AREAS, areaOf, byArea, categorize, forecast, hardest, lastEaseByCard, minutesOn, reviewsPerDay, streak, trueRetention, type CardCategory } from '../core/stats'
import { Bars, Heatmap, RetentionRing } from './charts'
import type { Card, DeckConfig, Note, RevlogEntry } from '../core/model'
import { clozeStrip } from '../core/render/cloze'

const LABEL: Record<CardCategory, string> = { new: 'Novos', learning: 'Aprendendo', mature: 'Dominados', forgotten: 'Esquecidos' }
const ORDER: CardCategory[] = ['mature', 'learning', 'forgotten', 'new']
const num = (n: number) => n.toLocaleString('pt-BR')
const fmtDay = (day: number) => new Date(day * 86_400_000 + 12 * 3_600_000).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
const plain = (html: string) => clozeStrip(html.replace(/<[^>]*>/g, ' ')).replace(/\{\{s::\*?([^/}]*)[^}]*\}\}/g, '$1').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

interface Data { cards: Card[]; notes: Map<string, Note>; revlog: RevlogEntry[]; cfg?: DeckConfig }

export function StatsScreen({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<Data | null>(null)
  const [area, setArea] = useState<string | null>(null)
  useBack(area !== null, () => setArea(null))

  useEffect(() => {
    Promise.all([db.cards.toArray(), db.notes.toArray(), db.revlog.toArray(), db.deckConfigs.toArray()]).then(([cards, notes, revlog, cfgs]) =>
      setData({ cards, notes: new Map(notes.map((n) => [n.id, n])), revlog, cfg: cfgs[0] }))
  }, [])

  const view = useMemo(() => {
    if (!data) return null
    const today = studyDay(Date.now())
    const inArea = (c: Card) => !area || (() => { const n = data.notes.get(c.noteId); return !!n && areaOf(n) === area })()
    const cards = data.cards.filter(inArea)
    const ids = new Set(cards.map((c) => c.id))
    const revlog = area ? data.revlog.filter((r) => ids.has(r.cardId)) : data.revlog
    const last = lastEaseByCard(revlog)
    const counts: Record<CardCategory, number> = { new: 0, learning: 0, mature: 0, forgotten: 0 }
    for (const c of cards) counts[categorize(c, last.get(c.id))]++
    const days30 = Array.from({ length: 30 }, (_, i) => fmtDay(today - 29 + i))
    const next30 = Array.from({ length: 30 }, (_, i) => (i === 0 ? 'hoje' : fmtDay(today + i)))
    const heatDays = 84
    const heatLabels = Array.from({ length: heatDays }, (_, i) => fmtDay(today - heatDays + 1 + i))
    return {
      today, counts, total: cards.length,
      retention: trueRetention(revlog, today, 30),
      streak: streak(data.revlog, today),
      todayReviews: reviewsPerDay(revlog, today, 1)[0],
      minutes: minutesOn(revlog, today),
      perDay: reviewsPerDay(revlog, today, 30), days30,
      forecast: forecast(cards, today, 30), next30,
      heat: reviewsPerDay(data.revlog, today, heatDays), heatLabels,
      areas: byArea(data.cards, data.notes, lastEaseByCard(data.revlog)),
      hardest: hardest(cards, 10).map((c) => ({ c, text: plain(data.notes.get(c.noteId)?.fields[0] ?? '') })),
    }
  }, [data, area])

  if (!view) return <div className="stats" />
  const ret = view.retention
  const target = Math.round((data?.cfg?.desiredRetention ?? 0.9) * 100)
  return (
    <div className="stats">
      <div className="home-head"><h1>Estatísticas</h1><button className="icon-btn" onClick={onBack} aria-label="Voltar">‹</button></div>
      <div className="filters">
        <button aria-pressed={area === null} onClick={() => setArea(null)}>Todas</button>
        {AREAS.map((a) => <button key={a} aria-pressed={area === a} onClick={() => setArea(a)}>{a}</button>)}
      </div>

      <div className="tile hero" data-testid="hero">
        <div className="label">Dominados</div>
        <div className="hero-line"><span className="hero-n">{num(view.counts.mature)}</span><span className="mute">de {num(view.total)} cards · {view.total ? Math.round((view.counts.mature / view.total) * 100) : 0}%</span></div>
        <div className="segbar-track" role="img" aria-label={ORDER.map((k) => `${LABEL[k]} ${view.counts[k]}`).join(', ')}>
          {ORDER.filter((k) => view.counts[k] > 0).map((k) => <div key={k} className={`seg-${k}`} style={{ flexGrow: view.counts[k] }} title={`${LABEL[k]}: ${view.counts[k]}`} />)}
        </div>
      </div>
      <div className="tiles four">
        {ORDER.map((k) => (
          <div className="tile" key={k} data-testid={`cat-${k}`}>
            <div className="label"><span className={`dot seg-${k}`} />{LABEL[k]}</div>
            <div className="value">{num(view.counts[k])}</div>
          </div>
        ))}
      </div>
      <div className="tiles two">
        <div className="tile ring-tile">
          <RetentionRing value={ret.total ? ret.passed / ret.total : null} target={target / 100} />
          <div><div className="value small">{ret.total ? `${Math.round((ret.passed / ret.total) * 100)}%` : '—'}</div><div className="sub">acerto · meta {target}%</div></div>
        </div>
        <div className="tile"><div className="value small">{view.streak} <span className="sub">{view.streak === 1 ? 'dia' : 'dias'}</span></div>
          <div className="sub">sequência · {view.todayReviews} revisões hoje · {view.minutes} min</div></div>
      </div>

      <h2>Dias estudados</h2>
      <Heatmap values={view.heat} labels={view.heatLabels} />

      <h2>Revisões por dia (30 dias)</h2>
      {view.perDay.some((v) => v > 0)
        ? <Bars values={view.perDay} labels={view.days30} ariaLabel="Revisões por dia nos últimos 30 dias" />
        : <p className="mute">Ainda não há revisões nos últimos 30 dias.</p>}

      <h2>Por área</h2>
      <table className="area-table">
        <thead><tr><th>Área</th><th>Novos</th><th>Aprend.</th><th>Domin.</th><th>Esquec.</th></tr></thead>
        <tbody>
          {AREAS.filter((a) => view.areas[a]).map((a) => (
            <tr key={a}><td>{a}</td>{(['new', 'learning', 'mature', 'forgotten'] as CardCategory[]).map((k) => <td key={k}>{view.areas[a][k]}</td>)}</tr>
          ))}
        </tbody>
      </table>

      <h2>Previsão (30 dias)</h2>
      <Bars values={view.forecast} labels={view.next30} ariaLabel="Cards vencendo nos próximos 30 dias" />

      <h2>Mais esquecidos</h2>
      {view.hardest.length
        ? <ul className="hard-list">{view.hardest.map(({ c, text }) => <li key={c.id}><span className="txt">{text || '(sem texto)'}</span><span className="n">{c.lapses}×</span></li>)}</ul>
        : <p className="mute">Nenhum card esquecido ainda.</p>}
    </div>
  )
}
