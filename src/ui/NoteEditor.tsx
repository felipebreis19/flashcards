import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { FlagMark } from './FlagMark'
import './browse.css'
import './study.css'
import { deleteNote, saveNote, setNoteSuspended, updateCards } from '../data/browse'
import { resolveMedia } from '../data/media'
import { softWrap } from './softWrap'
import { renderCard } from '../core/render'
import { FLAG_COLORS, FLAG_NAMES, type Collection } from '../core/search'
import { FieldEditor, FormatBar } from './FieldEditor'
import { loadCollapsed, saveCollapsed } from './browseColumns'
import { RobotSeal } from './RobotSeal'
import { OcclusionEditor } from './OcclusionEditor'
import { linkHost, safeLink } from '../core/link'
import { ZoomViewer, zoomHtmlFrom } from './ZoomViewer'
import { useBack } from './back'
import { isProvaTag, makeProvaTag, provaLabels, provaNames } from '../core/prova'
import type { Card, Flag, Note } from '../core/model'

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

export function TagEditor({ tags, all, onChange }: { tags: string[]; all: string[]; onChange: (t: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const parts = draft.split(/[\s,]+/).map((t) => t.trim()).filter(Boolean)
    const next = [...tags]
    for (const p of parts) if (!next.some((t) => t.toLowerCase() === p.toLowerCase())) next.push(p)
    setDraft('')
    if (next.length !== tags.length) onChange(next)
  }
  return (
    <div className="tag-editor">
      <div className="field-label">Tags</div>
      <div className="tags">
        {tags.map((t) => (
          <span key={t} className="tag-chip">{t.replace(/_/g, ' ')}
            <button aria-label={`Tirar a tag ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}>×</button>
          </span>
        ))}
        <input list="all-tags" value={draft} placeholder="+ tag" aria-label="Nova tag"
          onChange={(e) => setDraft(e.target.value)} onBlur={add}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } }} />
        <datalist id="all-tags">{all.map((t) => <option key={t} value={t} />)}</datalist>
      </div>
    </div>
  )
}

/** Campo próprio para a prova de origem: vira a tag Prova::NOME::ANO e aparece no topo do card. */
export function ProvaEditor({ tags, all, onChange }: { tags: string[]; all: string[]; onChange: (t: string[]) => void }) {
  const [nome, setNome] = useState('')
  const [ano, setAno] = useState('')
  const [err, setErr] = useState('')
  const provas = tags.filter(isProvaTag)
  const add = () => {
    if (!nome.trim() && !ano.trim()) return
    const tag = makeProvaTag(nome, ano, [...all, ...tags])
    if (!tag) { setErr('Preencha o nome da prova e o ano (ex.: SUS-SP e 2025).'); return }
    setErr(''); setNome(''); setAno('')
    if (!tags.some((t) => t.toLowerCase() === tag.toLowerCase())) onChange([...tags, tag])
  }
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); add() } }
  return (
    <div className="prova-editor">
      <div className="field-label">Prova de origem <span className="muted">· aparece no canto superior esquerdo do card</span></div>
      {provas.length > 0 && (
        <div className="tags">
          {provas.map((t) => (
            <span key={t} className="tag-chip prova-chip">{provaLabels([t])[0]}
              <button aria-label={`Tirar a prova ${provaLabels([t])[0]}`} onClick={() => onChange(tags.filter((x) => x !== t))}>×</button>
            </span>
          ))}
        </div>
      )}
      <div className="prova-row">
        <input list="prova-nomes" value={nome} placeholder="Prova (ex.: SUS-SP)" aria-label="Nome da prova"
          onChange={(e) => { setNome(e.target.value); setErr('') }} onKeyDown={onKey} />
        <datalist id="prova-nomes">{provaNames(all).map((n) => <option key={n} value={n.replace(/_/g, ' ')} />)}</datalist>
        <input className="prova-ano" value={ano} placeholder="Ano" aria-label="Ano da prova" inputMode="numeric" maxLength={4}
          onChange={(e) => { setAno(e.target.value.replace(/\D/g, '')); setErr('') }} onKeyDown={onKey} />
        <button className="pill-btn" onClick={add}>{provas.length ? '+ Outra prova' : '+ Prova'}</button>
      </div>
      {err && <p className="form-err" role="alert">{err}</p>}
    </div>
  )
}

/** Tags + prova: a prova fica no campo próprio e as demais tags no campo Tags. */
export function TagsAndProva({ tags, all, onChange }: { tags: string[]; all: string[]; onChange: (t: string[]) => void }) {
  const provas = tags.filter(isProvaTag)
  const others = tags.filter((t) => !isProvaTag(t))
  return (
    <>
      <ProvaEditor tags={tags} all={all} onChange={onChange} />
      <TagEditor tags={others} all={all.filter((t) => !isProvaTag(t))}
        onChange={(next) => onChange([...next.filter((t) => !isProvaTag(t)), ...provas, ...next.filter(isProvaTag).filter((t) => !provas.includes(t))])} />
    </>
  )
}

/** O que vai no canto superior esquerdo: a prova e o ano, ou "cai no IAMSPE" (igual ao estudo). */
function metaLabel(tags: string[]) {
  const provas = provaLabels(tags)
  if (provas.length) return provas.join(' · ')
  return tags.some((t) => t.toLowerCase() === 'iamspe::alta') ? 'cai no IAMSPE' : ''
}

export function Preview({ card, note, col, onClose }: { card: Card; note: Note; col: Collection; onClose: () => void }) {
  const [side, setSide] = useState<'front' | 'back'>('front')
  const [html, setHtml] = useState('')
  const nt = col.notetypes.get(note.notetypeId)
  const [showComment, setShowComment] = useState(true)
  const [commentHtml, setCommentHtml] = useState('')
  const [zoom, setZoom] = useState<string | null>(null)
  const openZoom = (e: { target: EventTarget | null }) => { const h = zoomHtmlFrom(e.target); if (h) setZoom(h) }
  useEffect(() => { resolveMedia(note.comment).then((h) => setCommentHtml(softWrap(h))) }, [note.comment])
  useEffect(() => {
    if (nt) resolveMedia(renderCard(note, nt, card.ord, side)).then((h) => setHtml(softWrap(h)))
  }, [note, nt, card.ord, side])
  return (
    <div className="preview-back" onClick={onClose}>
      <div className="preview" role="dialog" aria-label="Prévia do cartão" onClick={(e) => e.stopPropagation()}>
        <div className="card">
          <div className="card-meta">
            <span className="meta-left">
              <span className="hot">{metaLabel(note.tags)}</span>
              <span className="side-label">{side === 'front' ? 'Frente' : 'Verso'}</span>
            </span>
            {note.claudeSeal && <RobotSeal />}
          </div>
          <div className="card-body" onClick={openZoom} dangerouslySetInnerHTML={{ __html: html }} />
          {side === 'back' && note.comment.trim() && (
            <>
              <button className="comment-toggle" onClick={() => setShowComment((v) => !v)} aria-expanded={showComment}>
                {showComment ? 'Esconder comentário' : 'Mostrar comentário'}</button>
              {showComment && <div className="comment" onClick={openZoom} dangerouslySetInnerHTML={{ __html: commentHtml }} />}
            </>
          )}
          {side === 'back' && safeLink(note.link) && (
            <a className="q-link" href={safeLink(note.link)} target="_blank" rel="noopener noreferrer">
              Abrir questão <span aria-hidden="true">↗</span><span className="q-host">{linkHost(safeLink(note.link))}</span>
            </a>
          )}
        </div>
        <div className="preview-actions">
          <button onClick={() => setSide((s) => (s === 'front' ? 'back' : 'front'))}>{side === 'front' ? 'Mostrar resposta' : 'Ver frente'}</button>
          <button onClick={onClose}>Fechar</button>
        </div>
      </div>
      {zoom && <ZoomViewer html={zoom} onClose={() => setZoom(null)} />}
    </div>
  )
}

export function NoteEditor({ card, col, allTags, onNote, onCards, onDeleted, onBack, backLabel = '‹ Lista', alwaysBack = false }: {
  card: Card; col: Collection; allTags: string[]
  onNote: (n: Note, newCards: Card[], removedCards?: string[]) => void; onCards: (c: Card[]) => void; onDeleted: (noteId: string, cardIds: string[]) => void
  onBack: () => void
  /** texto do botão de voltar; no estudo ele aparece em qualquer tela */
  backLabel?: string; alwaysBack?: boolean
}) {
  const note = col.notes.get(card.noteId)!
  const nt = col.notetypes.get(note.notetypeId)
  const [draft, setDraft] = useState<Note>(note)
  const [status, setStatus] = useState<'salvo' | 'editando' | 'salvando'>('salvo')
  const [target, setTarget] = useState<HTMLDivElement | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)
  const [preview, setPreview] = useState(false)
  useBack(preview, () => setPreview(false))
  const [collapsed, setCollapsed] = useState<string[]>(loadCollapsed)
  const toggle = (name: string) => {
    const next = collapsed.includes(name) ? collapsed.filter((x) => x !== name) : [...collapsed, name]
    setCollapsed(next); saveCollapsed(next)
  }
  const latest = useRef({ draft: note, dirty: false })
  const timer = useRef<number | undefined>(undefined)

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    const { draft: d, dirty: isDirty } = latest.current
    if (!isDirty) return
    latest.current.dirty = false
    setStatus('salvando')
    const { note: saved, newCards, removedCards } = await saveNote(d)
    onNote(saved, newCards, removedCards)
    setStatus('salvo')
  }, [onNote])

  // salva ao sair do card ou da tela
  useEffect(() => () => { void flush() }, [flush])

  const change = (n: Note) => {
    setDraft(n); latest.current = { draft: n, dirty: true }; setStatus('editando')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { void flush() }, 900)
  }
  const setField = (i: number, html: string) => {
    const fields = [...latest.current.draft.fields]
    fields[i] = html
    change({ ...latest.current.draft, fields })
  }
  const patchCard = async (p: Parameters<typeof updateCards>[1]) => onCards(await updateCards([card.id], p))
  const [askSusp, setAskSusp] = useState<boolean | null>(null)
  const siblings = col.cards.filter((c) => c.noteId === card.noteId).length
  const names = nt?.fieldNames ?? note.fields.map((_, i) => `Campo ${i + 1}`)

  return (
    <div className="editor" aria-label="Editor do cartão">
      <div className="editor-top">
        <button className={'back' + (alwaysBack ? '' : ' narrow-only')} onClick={async () => { await flush(); onBack() }}>{backLabel}</button>
        <select aria-label="Baralho" value={card.deckId} onChange={(e) => patchCard({ deckId: e.target.value })}>
          {[...col.decks.values()].sort((a, b) => collator.compare(a.name, b.name)).map((d) => <option key={d.id} value={d.id}>{d.name.replace(/::/g, ' › ')}</option>)}
        </select>
        <span className="flags" role="group" aria-label="Bandeira">
          {[1, 2, 3, 4, 5, 6, 7].map((f) => (
            <button key={f} className={'flag-btn' + (card.flag === f ? ' on' : '')} style={{ ['--c' as string]: FLAG_COLORS[f] }}
              aria-label={`Bandeira ${FLAG_NAMES[f]}`} aria-pressed={card.flag === f}
              onClick={() => patchCard({ flag: (card.flag === f ? 0 : f) as Flag })}>
              <FlagMark color={FLAG_COLORS[f]} size={14} filled={card.flag === f} /></button>
          ))}
        </span>
        <button className="pill-btn" onClick={async () => { await flush(); setPreview(true) }}>Prévia</button>
      </div>
      <FormatBar target={target} cloze={nt?.kind === 'cloze'} onChanged={() => {}} />
      <div className="fields">
        {nt?.kind === 'image-occlusion' && (
          <OcclusionEditor occlusion={note.fields[0] ?? ''} image={note.fields[1] ?? ''}
            onChange={(occ, img) => {
              const fields = [...latest.current.draft.fields]
              fields[0] = occ; fields[1] = img
              change({ ...latest.current.draft, fields })
            }} />
        )}
        {note.fields.map((f, i) => nt?.kind === 'image-occlusion' && i < 2 ? null : (
          <FieldEditor key={note.id + ':' + i} label={names[i] ?? `Campo ${i + 1}`} html={f}
            onChange={(h) => setField(i, h)} onFocus={setTarget} onBlur={() => { void flush() }}
            collapsed={collapsed.includes(names[i] ?? '')} onToggle={() => toggle(names[i] ?? `Campo ${i + 1}`)} />
        ))}
        <FieldEditor key={note.id + ':comment'} label="Comentário" html={note.comment}
          onChange={(h) => change({ ...latest.current.draft, comment: h })} onFocus={setTarget} onBlur={() => { void flush() }}
          collapsed={collapsed.includes('Comentário')} onToggle={() => toggle('Comentário')} />
        <div className="link-field">
          <label className="field-label" htmlFor={'link-' + note.id}>Link da questão</label>
          <div className="link-row">
            <input id={'link-' + note.id} type="url" inputMode="url" placeholder="https://app.medway.com.br/…" value={draft.link ?? ''}
              onChange={(e) => change({ ...latest.current.draft, link: e.target.value.trim() })} onBlur={() => { void flush() }} />
            {safeLink(draft.link) && <a className="pill-btn" href={safeLink(draft.link)} target="_blank" rel="noopener noreferrer">Abrir ↗</a>}
          </div>
        </div>
        <TagsAndProva tags={draft.tags} all={allTags} onChange={(tags) => { change({ ...latest.current.draft, tags }); }} />
      </div>
      <div className="editor-foot">
        <label className="check"><input type="checkbox" checked={card.suspended} onChange={async (e) => { const v = e.target.checked; if (siblings > 1) setAskSusp(v); else await patchCard({ suspended: v }) }} /> Suspenso</label>
        {askSusp !== null && (
          <div className="flag-pop" role="group" aria-label="Suspender">
            <span className="susp-q">Esta nota tem {siblings} cards (omissões/oclusões).</span>
            <button className="pill-btn" onClick={async () => { const v = askSusp; setAskSusp(null); await patchCard({ suspended: v }) }}>{askSusp ? 'Suspender' : 'Reativar'} só este</button>
            <button className="pill-btn" onClick={async () => { const v = askSusp; setAskSusp(null); onCards((await setNoteSuspended(card.noteId, v)).cards) }}>{askSusp ? 'Suspender' : 'Reativar'} todos ({siblings})</button>
            <button className="pill-btn" onClick={() => setAskSusp(null)}>Cancelar</button>
          </div>
        )}
        <label className="check"><input type="checkbox" checked={draft.claudeSeal} onChange={(e) => change({ ...latest.current.draft, claudeSeal: e.target.checked })} /> Selo do Claude</label>
        <span className="save-status" aria-live="polite">{status === 'salvo' ? 'salvo ✓' : status === 'salvando' ? 'salvando…' : 'editando…'}</span>
        {confirmDel
          ? <span className="del-confirm">
              <button className="danger" onClick={async () => { const ids = await deleteNote(note.id); onDeleted(note.id, ids) }}>Toque de novo para apagar</button>
              <button onClick={() => setConfirmDel(false)}>Cancelar</button>
            </span>
          : <button className="danger-link" onClick={() => setConfirmDel(true)}>Apagar nota</button>}
      </div>
      {preview && <Preview card={card} note={draft} col={col} onClose={() => setPreview(false)} />}
    </div>
  )
}

