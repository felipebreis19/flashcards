import { useCallback, useEffect, useRef, useState } from 'react'
import { FlagMark } from './FlagMark'
import './study.css'
import { db } from '../data/db'
import { startSession, type Session } from '../data/study'
import { renderCard } from '../core/render'
import { resolveMedia } from '../data/media'
import { softWrap } from './softWrap'
import { loadSettings } from './settings'
import { RobotSeal } from './RobotSeal'
import type { Scope } from '../core/queue'
import type { Card, Ease, Flag, Note } from '../core/model'
import { saveNote, setNoteSuspended, updateCards } from '../data/browse'
import { FLAG_COLORS, FLAG_NAMES, type Collection } from '../core/search'
import { NoteEditor, TagEditor } from './NoteEditor'
import { StarMark } from './StarMark'
import { linkHost, safeLink } from '../core/link'
import './browse.css'
import { ZoomViewer, zoomHtmlFrom } from './ZoomViewer'
import { useBack } from './back'
import { addPeekButtons, PEEK_CLASS } from './peek'

const AREAS = ['GO', 'CIR', 'CM', 'PED', 'PREV']

/** "GO::Obstetrícia::Puerpério" → "Obstetrícia · Puerpério" (dois últimos níveis, "_" vira espaço). */
export function topicLabel(path: string): string {
  return path.split('::').slice(-2).map((p) => p.replace(/_/g, ' ')).join(' · ')
}

function pillFor(note: Note | undefined, scope: Scope): string {
  const medway = note?.tags.find((t) => AREAS.includes(t.split('::')[0]) && t.includes('::'))
  if (medway) return topicLabel(medway)
  return scope.kind === 'filter' ? scope.name : topicLabel(scope.kind === 'deck' ? scope.deckName : scope.tag)
}

export function StudyScreen({ scope, onExit }: { scope: Scope; onExit: () => void }) {
  const [settings] = useState(loadSettings)
  const session = useRef<Session | null>(null)
  const [, force] = useState(0)
  const [note, setNote] = useState<Note | undefined>()
  const [html, setHtml] = useState('')
  const [commentHtml, setCommentHtml] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [showComment, setShowComment] = useState(settings.alwaysShowComment)
  const [showLink, setShowLink] = useState(settings.alwaysShowLink)
  const [loading, setLoading] = useState(true)
  const shownAt = useRef(Date.now())
  const [sheet, setSheet] = useState<null | 'edit' | 'tags' | 'flag' | 'suspend'>(null)
  const [siblingCount, setSiblingCount] = useState(0)
  const [editCol, setEditCol] = useState<Collection | null>(null)
  const [allTags, setAllTags] = useState<string[]>([])
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null)
  const [zoom, setZoom] = useState<string | null>(null)
  // verso da oclusão: ver a imagem sem as ocultações (volta a esconder no próximo card)
  const [peek, setPeek] = useState(false)
  useBack(sheet !== null, () => setSheet(null))
  const openZoom = (e: { target: EventTarget | null }) => {
    if (e.target instanceof Element && e.target.closest('.fc-io-peek')) { setPeek((v) => !v); return }
    const h = zoomHtmlFrom(e.target, peek); if (h) setZoom(h)
  }
  const toastTimer = useRef<number | undefined>(undefined)
  const showToast = useCallback((text: string, undo?: () => void) => {
    window.clearTimeout(toastTimer.current)
    setToast({ text, undo })
    toastTimer.current = window.setTimeout(() => setToast(null), 5000)
  }, [])
  const cardRef = useRef<HTMLDivElement>(null)
  const [moreBelow, setMoreBelow] = useState(false)
  const checkMore = useCallback(() => {
    const el = cardRef.current
    setMoreBelow(!!el && el.scrollHeight - el.scrollTop - el.clientHeight > 8)
  }, [])
  const revealedRef = useRef(false)
  revealedRef.current = revealed

  const load = useCallback(async (side: 'front' | 'back') => {
    const cur = session.current?.current
    if (!cur) { setNote(undefined); setHtml(''); setCommentHtml(''); return }
    const n = await db.notes.get(cur.noteId)
    const nt = n ? await db.notetypes.get(n.notetypeId) : undefined
    setNote(n)
    const body = n && nt ? softWrap(await resolveMedia(renderCard(n, nt, cur.ord, side))) : ''
    setHtml(side === 'back' ? addPeekButtons(body) : body)
    setPeek(false)
    setCommentHtml(n?.comment.trim() ? softWrap(await resolveMedia(n.comment)) : '')
    if (side === 'front') shownAt.current = Date.now()
  }, [])

  /** Depois de mexer no card/nota fora da resposta: se ainda é o mesmo card, mantém o lado; senão vai para o próximo. */
  const afterChange = useCallback(async (prevId: string | undefined) => {
    const s = session.current
    if (s?.current && s.current.id === prevId) {
      await load(revealedRef.current ? 'back' : 'front')
    } else {
      setRevealed(false); setShowComment(settings.alwaysShowComment); setShowLink(settings.alwaysShowLink)
      await load('front')
    }
    force((x) => x + 1)
  }, [load])

  const changeCard = useCallback(async (patch: Parameters<typeof updateCards>[1], undoText?: string) => {
    const s = session.current
    const cur = s?.current
    if (!s || !cur) return
    const before: Card = { ...cur }
    const [updated] = await updateCards([cur.id], patch)
    if (updated) s.updateCard(updated)
    await afterChange(cur.id)
    if (undoText) showToast(undoText, async () => {
      const [back] = await updateCards([before.id], { flag: before.flag, suspended: before.suspended, deckId: before.deckId })
      if (back) s.updateCard(back)
      setToast(null)
      await afterChange(undefined)
    })
  }, [afterChange, showToast])

  const setFlag = useCallback(async (f: Flag) => {
    const cur = session.current?.current
    if (!cur) return
    const next = (cur.flag === f ? 0 : f) as Flag
    await changeCard({ flag: next })
    if (next !== 1 && cur.flag !== 1) showToast(next ? `Bandeira ${FLAG_NAMES[next].toLowerCase()}` : 'Bandeira tirada')
    setSheet(null)
  }, [changeCard, showToast])

  // com várias omissões/oclusões na mesma nota, pergunta: só este ou todos
  const doSuspend = useCallback(async (all: boolean) => {
    const s = session.current
    const cur = s?.current
    setSheet(null)
    if (!s || !cur) return
    const { cards, before } = all
      ? await setNoteSuspended(cur.noteId, true)
      : { cards: await updateCards([cur.id], { suspended: true }), before: [{ ...cur }] }
    cards.forEach((c) => s.updateCard(c))
    await afterChange(cur.id)
    showToast(cards.length > 1 ? `${cards.length} cards da nota suspensos` : 'Card suspenso', async () => {
      for (const v of [true, false]) {
        const ids = before.filter((c) => c.suspended === v).map((c) => c.id)
        if (ids.length) (await updateCards(ids, { suspended: v })).forEach((c) => s.updateCard(c))
      }
      setToast(null)
      await afterChange(undefined)
    })
  }, [afterChange, showToast])

  const suspend = useCallback(async () => {
    const cur = session.current?.current
    if (!cur) return
    const n = await db.cards.where('noteId').equals(cur.noteId).count()
    if (n > 1) { setSiblingCount(n); setSheet((v) => (v === 'suspend' ? null : 'suspend')) } else await doSuspend(false)
  }, [doSuspend])

  const openSheet = useCallback(async (kind: 'edit' | 'tags' | 'flag') => {
    const cur = session.current?.current
    if (!cur) return
    if (kind === 'flag') { setSheet((v) => (v === 'flag' ? null : 'flag')); return }
    const [notes, notetypes, decks] = await Promise.all([db.notes.toArray(), db.notetypes.toArray(), db.decks.toArray()])
    const tags = new Set<string>()
    notes.forEach((n) => n.tags.forEach((t) => tags.add(t)))
    setAllTags([...tags].sort((a, b) => a.localeCompare(b, 'pt-BR')))
    if (kind === 'edit') {
      setEditCol({ cards: await db.cards.where('noteId').equals(cur.noteId).toArray(), notes: new Map(notes.map((n) => [n.id, n])), notetypes: new Map(notetypes.map((n) => [n.id, n])), decks: new Map(decks.map((d) => [d.id, d])) })
    }
    setSheet(kind)
  }, [])

  const noteChanged = useCallback(async (n: Note) => {
    const cur = session.current?.current
    session.current?.updateNote(n)
    setEditCol((c) => c && { ...c, notes: new Map(c.notes).set(n.id, n) })
    await afterChange(cur?.id)
  }, [afterChange])

  const changeTags = useCallback(async (tags: string[]) => {
    if (!note) return
    const { note: saved } = await saveNote({ ...note, tags })
    await noteChanged(saved)
  }, [note, noteChanged])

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
    setShowComment(settings.alwaysShowComment)
    setShowLink(settings.alwaysShowLink)
    await load('front')
    force((x) => x + 1)
  }, [revealed, load])

  // volta ao card anterior (só a última resposta, uma vez)
  const undoAnswer = useCallback(async () => {
    const s = session.current
    if (!s?.canUndo) return
    if (!(await s.undo())) return
    setSheet(null)
    setRevealed(false)
    setShowComment(settings.alwaysShowComment)
    setShowLink(settings.alwaysShowLink)
    await load('front')
    force((x) => x + 1)
    showToast('Resposta desfeita')
  }, [load, showToast])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, textarea, [contenteditable]')) return
      if (zoom) { if (e.key === 'Escape') { e.preventDefault(); setZoom(null) } return }
      if (e.key === 'Escape' && sheet) { e.preventDefault(); setSheet(null); return }
      if (sheet === 'edit') return
      if ((e.ctrlKey || e.metaKey) && /^[1-7]$/.test(e.key)) { e.preventDefault(); setFlag(Number(e.key) as Flag); return }
      if (e.key === 'e' || e.key === 'E') { e.preventDefault(); openSheet('edit'); return }
      if (e.key === 't' || e.key === 'T') { e.preventDefault(); openSheet('tags'); return }
      if (e.key === '@') { e.preventDefault(); suspend(); return }
      if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); void undoAnswer(); return }
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal() }
      else if (revealed && settings.gradeButtons === 2 && ['1', '2', '3', '4'].includes(e.key)) answer(e.key === '1' ? 1 : 3)
      else if (revealed && ['1', '2', '3', '4'].includes(e.key)) answer(Number(e.key) as Ease)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [revealed, reveal, answer, settings.gradeButtons, sheet, setFlag, openSheet, suspend, undoAnswer, zoom])

  const s = session.current
  // cada card novo começa do topo; a sombra embaixo some quando não há mais nada para rolar
  const curId = session.current?.current?.id
  useEffect(() => { cardRef.current?.scrollTo?.(0, 0) }, [curId])
  useEffect(() => {
    const el = cardRef.current
    if (!el) return
    const raf = requestAnimationFrame(checkMore)
    const imgs = [...el.querySelectorAll('img')]
    imgs.forEach((i) => i.addEventListener('load', checkMore))
    return () => { cancelAnimationFrame(raf); imgs.forEach((i) => i.removeEventListener('load', checkMore)) }
  }, [html, revealed, showComment, showLink, checkMore])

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
  // tipo do card na tela, para sublinhar o número dele (como no Anki)
  const st = s.current?.state
  const kindNow = st === 'new' ? 'n' : st === 'review' ? 'r' : st ? 'l' : null
  const pct = Math.round((s.doneInSession / Math.max(1, s.doneInSession + remaining)) * 100)
  const hot = note?.tags.some((t) => t.toLowerCase() === 'iamspe::alta')
  const provas = provaLabels(note?.tags ?? [])
  const flag = s.current.flag
  const link = safeLink(note?.link)

  return (
    <div className="study">
      <div className="study-top">
        <button className="back" onClick={onExit} aria-label="Voltar">‹</button>
        <span className="pill">{pillFor(note, scope)}</span>
        {settings.counterMode === 'numbers'
          ? <span className="counter">
              <span className={'n' + (kindNow === 'n' ? ' now' : '')} aria-current={kindNow === 'n' || undefined}>{counts.new}</span>
              <span className={'l' + (kindNow === 'l' ? ' now' : '')} aria-current={kindNow === 'l' || undefined}>{counts.learning}</span>
              <span className={'r' + (kindNow === 'r' ? ' now' : '')} aria-current={kindNow === 'r' || undefined}>{counts.review}</span>
            </span>
          : <span className="counter"><span className="muted">faltam {remaining}</span></span>}
      </div>
      {settings.showProgressBar && <div className="progress" data-testid="progress"><div style={{ width: `${pct}%` }} /></div>}
      <div className="study-tools" role="toolbar" aria-label="Ações do card">
        <button onClick={undoAnswer} disabled={!s.canUndo} aria-label="Voltar ao card anterior" title="Voltar ao card anterior (Z)">
          <ToolIcon d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11" /><span className="lbl">Voltar</span></button>
        <button onClick={() => openSheet('edit')} aria-label="Editar" title="Editar (E)"><ToolIcon d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /><span className="lbl">Editar</span></button>
        <button onClick={() => openSheet('tags')} aria-label="Tags" title="Tags (T)"><ToolIcon d="M3 12V4h8l10 10-8 8L3 12zM7.5 7.5h.01" /><span className="lbl">Tags</span></button>
        <button onClick={() => openSheet('flag')} aria-label="Bandeira" title="Bandeira (Ctrl+1…7)" aria-expanded={sheet === 'flag'}>
          <ToolIcon d="M5 21V4M5 4h11l-2 4 2 4H5" color={flag > 1 ? FLAG_COLORS[flag] : undefined} /><span className="lbl">Bandeira</span></button>
        <button onClick={suspend} aria-label="Suspender" title="Suspender (@)"><ToolIcon d="M9 5v14M15 5v14" /><span className="lbl">Suspender</span></button>
      </div>
      {sheet === 'suspend' && (
        <div className="flag-pop" role="group" aria-label="Suspender">
          <span className="susp-q">Esta nota tem {siblingCount} cards (omissões/oclusões).</span>
          <button className="pill-btn" onClick={() => doSuspend(false)}>Suspender só este</button>
          <button className="pill-btn" onClick={() => doSuspend(true)}>Suspender todos ({siblingCount})</button>
          <button className="pill-btn" onClick={() => setSheet(null)}>Cancelar</button>
        </div>
      )}
      {sheet === 'flag' && (
        <div className="flag-pop" role="group" aria-label="Escolher bandeira">
          {[1, 2, 3, 4, 5, 6, 7].map((f) => (
            <button key={f} className={'flag-btn big' + (flag === f ? ' on' : '')} style={{ ['--c' as string]: FLAG_COLORS[f] }}
              aria-label={`Bandeira ${FLAG_NAMES[f]}`} aria-pressed={flag === f} title={FLAG_NAMES[f]} onClick={() => setFlag(f as Flag)}>
              <FlagMark color={FLAG_COLORS[f]} size={18} filled={flag === f} /></button>
          ))}
          {flag ? <button className="pill-btn" onClick={() => setFlag(flag as Flag)}>Tirar</button> : null}
        </div>
      )}
      {sheet === 'tags' && note && (
        <div className="tags-pop">
          <TagEditor tags={note.tags} all={allTags} onChange={changeTags} />
          <button className="pill-btn" onClick={() => setSheet(null)}>Pronto</button>
        </div>
      )}
      <div className={'card' + (moreBelow ? ' more-below' : '')} ref={cardRef} onScroll={checkMore}>
        <div className="card-meta">
          <span className="meta-left">
            {flag > 1 && <FlagMark color={FLAG_COLORS[flag]} title={`Bandeira ${FLAG_NAMES[flag]}`} />}
            <span className="hot">{provas.length ? provas.join(' · ') : hot ? 'cai no IAMSPE' : ''}</span>
          </span>
          <span className="meta-right">
            {note?.claudeSeal && <RobotSeal />}
            <button className={'star-toggle' + (flag === 1 ? ' on' : '')} onClick={() => setFlag(1)} aria-pressed={flag === 1}
              aria-label={flag === 1 ? 'Tirar dos importantes' : 'Marcar como importante'} title="Importante (Ctrl+1)">
              <StarMark size={18} decorative filled={flag === 1} />
            </button>
          </span>
        </div>
        <div className={'card-body' + (peek ? ' ' + PEEK_CLASS : '')} onClick={openZoom} dangerouslySetInnerHTML={{ __html: html }} />
        {revealed && (note?.comment.trim() || link) && (
          <div className="extras">
            <div className="extras-toggles">
              {note?.comment.trim() && <button className="comment-toggle" onClick={() => setShowComment((v) => !v)} aria-expanded={showComment}>Comentário</button>}
              {link && <button className="comment-toggle" onClick={() => setShowLink((v) => !v)} aria-expanded={showLink}>Link da questão</button>}
            </div>
            {showComment && note?.comment.trim() && <div className="comment" onClick={openZoom} dangerouslySetInnerHTML={{ __html: commentHtml }} />}
            {showLink && link && (
              <a className="q-link" href={link} target="_blank" rel="noopener noreferrer">
                Abrir questão <span aria-hidden="true">↗</span><span className="q-host">{linkHost(link)}</span>
              </a>
            )}
          </div>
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
      {sheet === 'edit' && editCol && (
        <div className="edit-sheet" role="dialog" aria-label="Editar card">
          <NoteEditor key={s.current.noteId} card={s.current} col={editCol} allTags={allTags} backLabel="‹ Voltar ao card" alwaysBack
            onNote={(n, _added, removed) => { if (removed?.length) s.removeCards(removed); void noteChanged(n) }}
            onCards={(cs) => { const prev = s.current?.id; const c = cs.find((x) => x.id === prev) ?? cs[0]; if (c) { cs.forEach((x) => s.updateCard(x)); setEditCol((x) => x && { ...x, cards: x.cards.map((y) => cs.find((z) => z.id === y.id) ?? y) }); if (c.suspended) setSheet(null); void afterChange(prev) } }}
            onDeleted={() => { setSheet(null); void afterChange(undefined) }}
            onBack={() => setSheet(null)} />
        </div>
      )}
      {zoom && <ZoomViewer html={zoom} onClose={() => setZoom(null)} />}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && <button onClick={toast.undo}>Desfazer</button>}
        </div>
      )}
    </div>
  )
}

/** Tags `Prova::NOME::ANO` viram "NOME ANO" (ex.: Prova::FAMEMA-SP::2026 → "FAMEMA-SP 2026"). */
export function provaLabels(tags: string[]): string[] {
  const out: string[] = []
  for (const t of tags) {
    const parts = t.split('::')
    if (parts[0].toLowerCase() !== 'prova' || !parts[1]) continue
    const label = parts.slice(1).join(' ').replace(/_/g, ' ')
    if (!out.includes(label)) out.push(label)
  }
  return out
}

function ToolIcon({ d, color }: { d: string; color?: string }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill={color ? color : 'none'} fillOpacity={color ? 0.9 : 0} stroke={color ?? 'currentColor'}
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  )
}
