import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './browse.css'
import './add.css'
import { db } from '../data/db'
import { createDeck, createNote, ensureSubstitutionNotetype, findDuplicate } from '../data/create'
import { FieldEditor, FormatBar } from './FieldEditor'
import { TagsAndProva } from './NoteEditor'
import { OcclusionEditor } from './OcclusionEditor'
import type { Deck, Notetype } from '../core/model'

const KEY = 'fc.addLast'
interface Last { notetypeId?: string; deckId?: string; tags?: string[] }
const loadLast = (): Last => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Last } catch { return {} } }
const saveLast = (l: Last) => { try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { /* storage indisponível */ } }
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

/** Formulário para criar baralho ou sub-baralho (usado no Adicionar e na tela inicial). */
export function NewDeckForm({ decks, defaultParent = '', onCreated, onCancel }: {
  decks: Deck[]; defaultParent?: string; onCreated: (d: Deck) => void; onCancel: () => void
}) {
  const [name, setName] = useState('')
  const [parent, setParent] = useState(defaultParent)
  const [err, setErr] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = name.trim()
    if (!clean) { setErr('Dê um nome ao baralho.'); return }
    if (clean.includes('::')) { setErr('Use o campo "Dentro de" para criar um sub-baralho.'); return }
    const full = parent ? `${parent}::${clean}` : clean
    if (decks.some((d) => d.name.toLowerCase() === full.toLowerCase())) { setErr('Já existe um baralho com esse nome aqui.'); return }
    onCreated(await createDeck(full))
  }
  return (
    <form className="new-deck" onSubmit={submit} aria-label="Novo baralho">
      <label><span>Nome do baralho</span>
        <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setErr('') }} placeholder="Ex.: 6 🧠 Neurologia" />
      </label>
      <label><span>Dentro de</span>
        <select value={parent} onChange={(e) => setParent(e.target.value)}>
          <option value="">Nenhum (baralho principal)</option>
          {[...decks].sort((a, b) => collator.compare(a.name, b.name)).map((d) => <option key={d.id} value={d.name}>{d.name.replace(/::/g, ' › ')}</option>)}
        </select>
      </label>
      {err && <p className="form-err" role="alert">{err}</p>}
      <div className="row-btns">
        <button type="button" className="pill-btn" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="primary-btn">Criar baralho</button>
      </div>
    </form>
  )
}

export function AddScreen({ onBack }: { onBack: () => void }) {
  const [nts, setNts] = useState<Notetype[]>([])
  const [decks, setDecks] = useState<Deck[]>([])
  const [usage, setUsage] = useState<Map<string, number>>(new Map())
  const [allTags, setAllTags] = useState<string[]>([])
  const last = useRef(loadLast())
  const [ntId, setNtId] = useState(last.current.notetypeId ?? '')
  const [deckId, setDeckId] = useState(last.current.deckId ?? '')
  const [tags, setTags] = useState<string[]>(last.current.tags ?? [])
  const [fields, setFields] = useState<string[]>([])
  const [comment, setComment] = useState('')
  const [link, setLink] = useState('')
  const [round, setRound] = useState(0)
  const [target, setTarget] = useState<HTMLDivElement | null>(null)
  const [newDeck, setNewDeck] = useState(false)
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null)
  const [dup, setDup] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    (async () => {
      await ensureSubstitutionNotetype()
      const [types, ds, notes] = await Promise.all([db.notetypes.toArray(), db.decks.toArray(), db.notes.toArray()])
      const u = new Map<string, number>()
      const t = new Set<string>()
      notes.forEach((n) => { u.set(n.notetypeId, (u.get(n.notetypeId) ?? 0) + 1); n.tags.forEach((x) => t.add(x)) })
      const usable = [...types].sort((a, b) => (u.get(b.id) ?? 0) - (u.get(a.id) ?? 0) || collator.compare(a.name, b.name))
      setNts(usable); setDecks(ds); setUsage(u); setAllTags([...t].sort(collator.compare))
      setNtId((cur) => usable.some((x) => x.id === cur) ? cur : usable[0]?.id ?? '')
      setDeckId((cur) => ds.some((d) => d.id === cur) ? cur : [...ds].sort((a, b) => collator.compare(a.name, b.name))[0]?.id ?? '')
    })()
  }, [])

  const nt = nts.find((x) => x.id === ntId)
  useEffect(() => { if (nt) setFields(nt.fieldNames.map(() => '')) }, [nt, round])

  const sortedDecks = useMemo(() => [...decks].sort((a, b) => collator.compare(a.name, b.name)), [decks])

  const add = useCallback(async () => {
    if (!nt || busy) return
    if (!deckId) { setMsg({ text: 'Escolha um baralho.', err: true }); return }
    setBusy(true)
    try {
      const { cards } = await createNote({ notetypeId: nt.id, deckId, fields, tags, comment, link: link.trim() })
      saveLast({ notetypeId: nt.id, deckId, tags })
      last.current = { notetypeId: nt.id, deckId, tags }
      setMsg({ text: cards.length === 1 ? 'Card adicionado ✓' : `Card adicionado ✓ (${cards.length} cartões)` })
      setComment(''); setLink(''); setDup(false); setTarget(null)
      setRound((r) => r + 1)
    } catch (e) {
      setMsg({ text: (e as Error).message, err: true })
    } finally { setBusy(false) }
  }, [nt, deckId, fields, tags, comment, link, busy])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void add() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [add])

  const checkDup = async (front: string) => { if (nt) setDup(!!(await findDuplicate(nt.id, front))) }

  return (
    <div className="add-screen">
      <header className="add-head">
        <button className="back" onClick={onBack}>‹ Baralhos</button>
        <h1>Adicionar</h1>
      </header>
      <div className="add-pickers">
        <label><span>Tipo</span>
          <select value={ntId} onChange={(e) => { setNtId(e.target.value); setMsg(null); setDup(false) }} aria-label="Tipo de card">
            {nts.map((x) => <option key={x.id} value={x.id}>{x.name}{usage.get(x.id) ? '' : x.kind === 'substitution' ? ' (novo)' : ''}</option>)}
          </select>
        </label>
        <label><span>Baralho</span>
          <select value={deckId} onChange={(e) => setDeckId(e.target.value)} aria-label="Baralho">
            {sortedDecks.map((d) => <option key={d.id} value={d.id}>{d.name.replace(/::/g, ' › ')}</option>)}
          </select>
        </label>
        <button className="pill-btn" onClick={() => setNewDeck((v) => !v)} aria-expanded={newDeck}>+ Novo baralho</button>
      </div>
      {newDeck && (
        <NewDeckForm decks={decks} defaultParent={decks.find((d) => d.id === deckId)?.name.split('::')[0] ?? ''}
          onCancel={() => setNewDeck(false)}
          onCreated={async (d) => { setDecks(await db.decks.toArray()); setDeckId(d.id); setNewDeck(false); setMsg({ text: `Baralho "${d.name.split('::').pop()}" criado ✓` }) }} />
      )}
      <div className="editor add-editor">
        <FormatBar target={target} cloze={nt?.kind === 'cloze'} substitution={nt?.kind === 'substitution'} onChanged={() => {}} />
        <div className="fields">
          {nt?.kind === 'cloze' && <p className="hint">Selecione o texto e toque em […] para esconder. Lacunas com o mesmo número aparecem juntas.</p>}
          {nt?.kind === 'substitution' && <p className="hint">Selecione a palavra certa e toque em a/b; depois troque "errado" pelas opções erradas, separadas por /.</p>}
          {nt?.kind === 'image-occlusion' && (
            <OcclusionEditor key={`occ:${nt.id}:${round}`} occlusion="" image=""
              onChange={(occ, img) => setFields((f) => { const n = [...f]; n[0] = occ; n[1] = img; return n })} />
          )}
          {nt?.fieldNames.map((name, i) => nt.kind === 'image-occlusion' && i < 2 ? null : (
            <FieldEditor key={`${nt.id}:${round}:${i}`} label={name} html=""
              onChange={(h) => setFields((f) => { const n = [...f]; n[i] = h; return n })}
              onFocus={setTarget} onBlur={i === 0 ? () => void checkDup(fields[0] ?? '') : undefined} />
          ))}
          {dup && <p className="form-err" role="alert">Já existe um card com essa mesma frente.</p>}
          <FieldEditor key={`comment:${round}`} label="Comentário" html="" onChange={setComment} onFocus={setTarget} />
          <div className="link-field">
            <label className="field-label" htmlFor="add-link">Link da questão</label>
            <div className="link-row">
              <input id="add-link" type="url" inputMode="url" placeholder="https://app.medway.com.br/…" value={link} onChange={(e) => setLink(e.target.value)} />
            </div>
          </div>
          <TagsAndProva tags={tags} all={allTags} onChange={setTags} />
        </div>
        <div className="editor-foot">
          <span className={'save-status' + (msg?.err ? ' err' : '')} role="status" aria-live="polite">{msg?.text ?? ''}</span>
          <button className="primary-btn" onClick={() => void add()} disabled={busy} title="Adicionar (Ctrl+Enter)">Adicionar</button>
        </div>
      </div>
    </div>
  )
}
