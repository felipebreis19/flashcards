import { useEffect, useRef, useState, type ClipboardEvent } from 'react'
import { resolveMedia, unresolveMedia } from '../data/media'
import { storePastedImage } from '../data/browse'
import { plainText } from '../core/search'
import { ZoomViewer } from './ZoomViewer'

/**
 * Campo de texto rico (contentEditable). Não é controlado pelo React: o HTML entra quando
 * o campo é montado e sai por onChange, com as imagens já convertidas de volta para o nome do arquivo.
 */
export function FieldEditor({ label, html, onChange, onFocus, onBlur, collapsed = false, onToggle }: {
  label: string; html: string
  /** minimizado: mostra só uma linha de resumo (o campo continua montado) */
  collapsed?: boolean; onToggle?: () => void
  onChange: (html: string) => void
  onFocus?: (el: HTMLDivElement) => void
  onBlur?: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const typed = useRef(false)
  const [zoom, setZoom] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const el = ref.current
    if (!el) return
    el.innerHTML = html
    resolveMedia(html).then((h) => { if (alive && h !== html && !typed.current) el.innerHTML = h })
    return () => { alive = false }
    // o HTML só é aplicado na montagem; quem usa troca a key ao mudar de nota
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const emit = () => { typed.current = true; if (ref.current) onChange(unresolveMedia(ref.current.innerHTML)) }

  const onPaste = async (e: ClipboardEvent<HTMLDivElement>) => {
    const img = [...e.clipboardData.items].find((i) => i.kind === 'file' && i.type.startsWith('image/'))
    if (!img) return
    const file = img.getAsFile()
    if (!file) return
    e.preventDefault()
    const { url } = await storePastedImage(file)
    ref.current?.focus()
    document.execCommand('insertHTML', false, `<img src="${url}">`)
    emit()
  }

  return (
    <div className={'field' + (collapsed ? ' collapsed' : '')}>
      {onToggle
        ? <button type="button" className="field-label toggle" onClick={onToggle} aria-expanded={!collapsed}
            aria-label={collapsed ? `Mostrar ${label}` : `Minimizar ${label}`}>{collapsed ? '▸' : '▾'} {label}</button>
        : <div className="field-label">{label}</div>}
      {collapsed && <button type="button" className="field-summary" onClick={onToggle}>{plainText(html) || 'vazio'}</button>}
      <div ref={ref} hidden={collapsed} className="field-input card-body" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={label}
        onInput={emit} onPaste={onPaste} onFocus={() => ref.current && onFocus?.(ref.current)} onBlur={onBlur}
        onClick={(e) => { if (e.target instanceof HTMLImageElement) setZoom(e.target.outerHTML) }} />
      {zoom && <ZoomViewer html={zoom} onClose={() => setZoom(null)} />}
    </div>
  )
}

/**
 * Cores fixas no tom do tema "clínico editorial" (papel e terracota). São tons médios,
 * legíveis tanto no papel claro quanto no modo escuro.
 */
export const THEME_COLORS = [
  { name: 'Terracota', v: '#C2502A' }, { name: 'Sálvia', v: '#4E8A5C' }, { name: 'Ardósia', v: '#3D74A8' },
  { name: 'Ocre', v: '#B8862B' }, { name: 'Ameixa', v: '#8E5A86' },
]
/** Marca-texto translúcido: funciona no claro e no escuro sem apagar o texto. */
export const THEME_MARKS = [
  { name: 'Âmbar', v: 'rgba(224, 168, 60, 0.35)' }, { name: 'Sálvia', v: 'rgba(110, 170, 120, 0.32)' }, { name: 'Terracota', v: 'rgba(214, 110, 80, 0.28)' },
]

const RECENT_KEY = 'fc.recentColors'
export function loadRecentColors(): string[] {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)).slice(0, 4) : [] } catch { return [] }
}
export function pushRecentColor(c: string): string[] {
  const next = [c.toLowerCase(), ...loadRecentColors().filter((x) => x.toLowerCase() !== c.toLowerCase())].slice(0, 4)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)) } catch { /* storage indisponível */ }
  return next
}

/** Barra de formatação. Usa onMouseDown + preventDefault para não tirar a seleção do campo. */
export function FormatBar({ target, cloze, substitution = false, onChanged }: { target: HTMLDivElement | null; cloze: boolean; substitution?: boolean; onChanged: () => void }) {
  const [recent, setRecent] = useState<string[]>(loadRecentColors)
  const saved = useRef<Range | null>(null)
  const run = (cmd: string, value?: string) => {
    if (!target) return
    if (document.activeElement !== target) target.focus()
    if (saved.current) {
      const sel = window.getSelection()
      sel?.removeAllRanges(); sel?.addRange(saved.current); saved.current = null
    }
    if (cmd === 'hiliteColor' && !document.queryCommandSupported?.('hiliteColor')) cmd = 'backColor'
    document.execCommand('styleWithCSS', false, 'true')
    document.execCommand(cmd, false, value)
    target.dispatchEvent(new Event('input', { bubbles: true }))
    onChanged()
  }
  const keepSelection = () => {
    const sel = window.getSelection()
    if (target && sel?.rangeCount && target.contains(sel.anchorNode)) saved.current = sel.getRangeAt(0).cloneRange()
  }
  const addCloze = () => {
    if (!target) return
    const sel = window.getSelection()
    if (!sel || !sel.rangeCount || !target.contains(sel.anchorNode)) return
    const n = Math.max(0, ...[...target.innerText.matchAll(/\{\{c(\d+)::/g)].map((m) => Number(m[1]))) + 1
    const box = document.createElement('div')
    box.appendChild(sel.getRangeAt(0).cloneContents())
    document.execCommand('insertHTML', false, `{{c${n}::${box.innerHTML}}}`)
    target.dispatchEvent(new Event('input', { bubbles: true }))
    onChanged()
  }
  const addSubstitution = () => {
    if (!target) return
    const sel = window.getSelection()
    if (!sel || !sel.rangeCount || !target.contains(sel.anchorNode)) return
    const box = document.createElement('div')
    box.appendChild(sel.getRangeAt(0).cloneContents())
    // a certa vem marcada com *; depois da / ficam as opções erradas
    document.execCommand('insertHTML', false, `{{s::*${box.innerHTML || 'certo'}/errado}}`)
    target.dispatchEvent(new Event('input', { bubbles: true }))
    onChanged()
  }
  const b = (label: string, title: string, fn: () => void, cls = '') => (
    <button type="button" className={'fb ' + cls} title={title} aria-label={title} disabled={!target}
      onMouseDown={(e) => { e.preventDefault(); fn() }}>{label}</button>
  )
  const swatch = (key: string, title: string, color: string, fn: () => void, mark = false) => (
    <button key={key} type="button" className={'fb swatch' + (mark ? ' mark' : '')} title={title} aria-label={title} disabled={!target}
      onMouseDown={(e) => { e.preventDefault(); fn() }}><span style={{ background: color }} /></button>
  )
  return (
    <div className="format-bar" role="toolbar" aria-label="Formatação">
      {b('B', 'Negrito', () => run('bold'), 'fb-b')}
      {b('I', 'Itálico', () => run('italic'), 'fb-i')}
      {b('U', 'Sublinhado', () => run('underline'), 'fb-u')}
      {b('x²', 'Sobrescrito', () => run('superscript'))}
      {b('x₂', 'Subscrito', () => run('subscript'))}
      <span className="fb-sep" />
      {THEME_COLORS.map((c) => swatch(c.v, `Cor ${c.name}`, c.v, () => run('foreColor', c.v)))}
      {THEME_MARKS.map((c) => swatch(c.v, `Marca-texto ${c.name}`, c.v, () => run('hiliteColor', c.v), true))}
      <span className="fb-sep" />
      <label className={'fb swatch spectrum' + (target ? '' : ' off')} title="Escolher outra cor" onMouseDown={keepSelection} onTouchStart={keepSelection}>
        <span />
        <input type="color" aria-label="Escolher outra cor" disabled={!target}
          onChange={(e) => { const c = e.target.value; run('foreColor', c); setRecent(pushRecentColor(c)) }} />
      </label>
      {recent.map((c) => swatch('r' + c, `Cor recente ${c}`, c, () => { run('foreColor', c); setRecent(pushRecentColor(c)) }))}
      <span className="fb-sep" />
      {b('•', 'Lista', () => run('insertUnorderedList'))}
      {b('1.', 'Lista numerada', () => run('insertOrderedList'))}
      {b('⌫', 'Limpar formatação', () => run('removeFormat'))}
      {cloze && <>{<span className="fb-sep" />}{b('[…]', 'Nova omissão com o texto selecionado', addCloze, 'fb-cloze')}</>}
      {substitution && <>{<span className="fb-sep" />}{b('a/b', 'Nova substituição com o texto selecionado', addSubstitution, 'fb-cloze')}</>}
    </div>
  )
}
