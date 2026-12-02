import { useCallback, useEffect, useRef, useState } from 'react'
import './study.css'
import { db } from '../data/db'
import { startSession, type Session } from '../data/study'
import { renderCard } from '../core/render'
import { resolveMedia } from '../data/media'
import { loadSettings } from './settings'
import { RobotSeal } from './RobotSeal'
import type { Scope } from '../core/queue'
import type { Ease, Note } from '../core/model'

const AREAS = ['GO', 'CIR', 'CM', 'PED', 'PREV']

/** "GO::Obstetrícia::Puerpério" → "Obstetrícia · Puerpério" (dois últimos níveis, "_" vira espaço). */
export function topicLabel(path: string): string {
  return path.split('::').slice(-2).map((p) => p.replace(/_/g, ' ')).join(' · ')
}

function pillFor(note: Note | undefined, scope: Scope): string {
  const medway = note?.tags.find((t) => AREAS.includes(t.split('::')[0]) && t.includes('::'))
  if (medway) return topicLabel(medway)
  return topicLabel(scope.kind === 'deck' ? scope.deckName : scope.tag)
}

export function StudyScreen({ scope, onExit }: { scope: Scope; onExit: () => void }) {
  const [settings] = useState(loadSettings)
  const session = useRef<Session | null>(null)
  const [, force] = useState(0)
  const [note, setNote] = useState<Note | undefined>()
  const [html, setHtml] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [showComment, setShowComment] = useState(false)
  const [loading, setLoading] = useState(true)
  const shownAt = useRef(Date.now())

  const load = useCallback(async (side: 'front' | 'back') => {
    const cur = session.current?.current
    if (!cur) { setNote(undefined); setHtml(''); return }
    const n = await db.notes.get(cur.noteId)
    const nt = n ? await db.notetypes.get(n.notetypeId) : undefined
    setNote(n)
    setHtml(n && nt ? await resolveMedia(renderCard(n, nt, cur.ord, side)) : '')
    if (side === 'front') shownAt.current = Date.now()
  }, [])

  useEffect(() => {
    let alive = true
    startSession(scope).then(async (s) => {
      if (!alive) return
      session.current = s
      await load('front')
      setLoading(false)
    })
    return () => { alive = false }
  }, [scope, load])

  const reveal = useCallback(async () => {
    if (revealed || !session.current?.current) return
    await load('back')
    setRevealed(true)
  }, [revealed, load])

  const answer = useCallback(async (ease: Ease) => {
    const s = session.current
    if (!s?.current || !revealed) return
    await s.answer(ease, Date.now() - shownAt.current)
    setRevealed(false)
    setShowComment(false)
    await load('front')
    force((x) => x + 1)
  }, [revealed, load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, [contenteditable]')) return
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal() }
      else if (revealed && settings.gradeButtons === 2 && ['1', '2', '3', '4'].includes(e.key)) answer(e.key === '1' ? 1 : 3)
      else if (revealed && ['1', '2', '3', '4'].includes(e.key)) answer(Number(e.key) as Ease)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [revealed, reveal, answer, settings.gradeButtons])

  const s = session.current
  if (loading) return <div className="study" />
  if (!s?.current) {
    return (
      <div className="study"><div className="done">
        <p>Tudo revisado por aqui.</p>
        <button onClick={onExit}>Voltar</button>
      </div></div>
    )
  }
  const { counts } = s
  const remaining = counts.new + counts.learning + counts.review
  const pct = Math.round((s.doneInSession / Math.max(1, s.doneInSession + remaining)) * 100)
  const hot = note?.tags.some((t) => t.toLowerCase() === 'iamspe::alta')

  return (
    <div className="study">
      <div className="study-top">
        <button className="back" onClick={onExit} aria-label="Voltar">‹</button>
        <span className="pill">{pillFor(note, scope)}</span>
        {settings.counterMode === 'numbers'
          ? <span className="counter"><span className="n">{counts.new}</span><span className="l">{counts.learning}</span><span className="r">{counts.review}</span></span>
          : <span className="counter"><span className="muted">faltam {remaining}</span></span>}
      </div>
      {settings.showProgressBar && <div className="progress" data-testid="progress"><div style={{ width: `${pct}%` }} /></div>}
      <div className="card">
        <div className="card-meta">
          <span className="hot">{hot ? 'cai no IAMSPE' : ''}</span>
          {note?.claudeSeal && <RobotSeal />}
        </div>
        <div className="card-body" dangerouslySetInnerHTML={{ __html: html }} />
        {revealed && note?.comment && (
          <>
            <button className="comment-toggle" onClick={() => setShowComment((v) => !v)} aria-expanded={showComment}>Comentário</button>
            {showComment && <div className="comment" dangerouslySetInnerHTML={{ __html: note.comment }} />}
          </>
        )}
      </div>
      {!revealed
        ? <button className="show-answer" onClick={reveal}>Mostrar resposta</button>
        : (
          settings.gradeButtons === 2 ? (
            <div className="grades two">
              <button className="g1" onClick={() => answer(1)}>Errei</button>
              <button className="g3" onClick={() => answer(3)}>Acertei</button>
            </div>
          ) : (
          <div className="grades">
            <button className="g1" onClick={() => answer(1)}>De novo</button>
            <button className="g2" onClick={() => answer(2)}>Difícil</button>
            <button className="g3" onClick={() => answer(3)}>Bom</button>
            <button className="g4" onClick={() => answer(4)}>Fácil</button>
          </div>
          )
        )}
    </div>
  )
}
