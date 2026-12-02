import { useEffect, useRef, type ClipboardEvent } from 'react'
import { resolveMedia, unresolveMedia } from '../data/media'
import { storePastedImage } from '../data/browse'
import { plainText } from '../core/search'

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
        onInput={emit} onPaste={onPaste} onFocus={() => ref.current && onFocus?.(ref.current)} onBlur={onBlur} />
    </div>
  )
}

const COLORS = [
  { name: 'Vermelho', v: '#E03131' }, { name: 'Verde', v: '#2F9E8F' }, { name: 'Azul', v: '#1971C2' },
  { name: 'Terracota', v: '#C2502A' }, { name: 'Roxo', v: '#7048E8' },
]
const MARKS = [{ name: 'Amarelo', v: '#FFE066' }, { name: 'Verde-claro', v: '#B2F2BB' }, { name: 'Rosa', v: '#FCC2D7' }]

/** Barra de formatação. Usa onMouseDown + preventDefault para não tirar a seleção do campo. */
export function FormatBar({ target, cloze, onChanged }: { target: HTMLDivElement | null; cloze: boolean; onChanged: () => void }) {
  const run = (cmd: string, value?: string) => {
    if (!target) return
    if (document.activeElement !== target) target.focus()
    if (cmd === 'hiliteColor' && !document.queryCommandSupported?.('hiliteColor')) cmd = 'backColor'
    document.execCommand('styleWithCSS', false, 'true')
    document.execCommand(cmd, false, value)
    target.dispatchEvent(new Event('input', { bubbles: true }))
    onChanged()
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
  const b = (label: string, title: string, fn: () => void, cls = '') => (
    <button type="button" className={'fb ' + cls} title={title} aria-label={title} disabled={!target}
      onMouseDown={(e) => { e.preventDefault(); fn() }}>{label}</button>
  )
  return (
    <div className="format-bar" role="toolbar" aria-label="Formatação">
      {b('B', 'Negrito', () => run('bold'), 'fb-b')}
      {b('I', 'Itálico', () => run('italic'), 'fb-i')}
      {b('U', 'Sublinhado', () => run('underline'), 'fb-u')}
      {b('x²', 'Sobrescrito', () => run('superscript'))}
      {b('x₂', 'Subscrito', () => run('subscript'))}
      <span className="fb-sep" />
      {COLORS.map((c) => (
        <button key={c.v} type="button" className="fb swatch" title={`Cor ${c.name}`} aria-label={`Cor ${c.name}`} disabled={!target}
          onMouseDown={(e) => { e.preventDefault(); run('foreColor', c.v) }}><span style={{ background: c.v }} /></button>
      ))}
      {MARKS.map((c) => (
        <button key={c.v} type="button" className="fb swatch mark" title={`Marca-texto ${c.name}`} aria-label={`Marca-texto ${c.name}`} disabled={!target}
          onMouseDown={(e) => { e.preventDefault(); run('hiliteColor', c.v) }}><span style={{ background: c.v }} /></button>
      ))}
      <span className="fb-sep" />
      {b('•', 'Lista', () => run('insertUnorderedList'))}
      {b('1.', 'Lista numerada', () => run('insertOrderedList'))}
      {b('⌫', 'Limpar formatação', () => run('removeFormat'))}
      {cloze && <>{<span className="fb-sep" />}{b('[…]', 'Nova omissão com o texto selecionado', addCloze, 'fb-cloze')}</>}
    </div>
  )
}
