import type { Card, Deck, Note, Notetype } from './model'
import { clozeOrds } from './render/cloze'
import { studyDay } from './days'

/** minúsculas, sem acento: "Hártmann" → "hartmann" */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/** Texto puro de um campo HTML (sem tags, entidades comuns decodificadas, espaços normalizados). */
export function plainText(html: string): string {
  return html
    .replace(/<(br|\/p|\/div|\/li|\/tr|hr)\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (all, e: string) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      return ENTITIES[e.toLowerCase()] ?? all
    })
    .replace(/\s+/g, ' ')
    .trim()
}

/** Onde procurar: frente (pergunta), verso (demais campos) e comentário. */
export interface SearchIn { front: boolean; back: boolean; comment: boolean }
export const SEARCH_ALL: SearchIn = { front: true, back: true, comment: true }

/** Texto de busca de uma nota, sem as marcações de omissão/substituição. Na oclusão, a "frente" é o cabeçalho. */
export function noteSearchText(note: Note, nt?: Notetype, where: SearchIn = SEARCH_ALL): string {
  const frontIdx = nt?.kind === 'image-occlusion' ? 2 : 0
  const parts: string[] = []
  note.fields.forEach((f, i) => { if (i === frontIdx ? where.front : where.back) parts.push(f) })
  if (where.comment) parts.push(note.comment)
  const raw = parts.join(' ')
    .replace(/\{\{c\d+::image-occlusion:[^}]*\}\}/g, ' ')
    .replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, '$1')
    .replace(/\{\{s::([\s\S]*?)\}\}/g, (_a, b: string) => b.replace(/(^|\/)\*/g, '$1').replace(/\//g, ' / '))
  return fold(plainText(raw))
}

export type StateFilter = 'new' | 'learning' | 'review' | 'suspended'
export const FLAG_NAMES = ['', 'Vermelha (importante)', 'Laranja', 'Verde', 'Azul', 'Rosa', 'Turquesa', 'Roxa'] as const
export const FLAG_COLORS = ['', '#E5484D', '#F76B15', '#30A46C', '#3E63DD', '#E93D82', '#12A594', '#8E4EC6'] as const

/** Filtros escolhidos na barra lateral (um de cada tipo). */
export interface Filters { deck?: string; tag?: string; flag?: number; state?: StateFilter; notetypeId?: string }

export interface Term { kind: 'text' | 'deck' | 'tag' | 'flag' | 'is' | 'has' | 'lapses'; value: string; neg: boolean }

/** Lê "hartmann -sigmoide "duas palavras" deck:GO tag:CIR::Coloprocto flag:1 is:new". */
export function parseQuery(q: string): Term[] {
  const terms: Term[] = []
  const re = /(-?)(?:(deck|tag|flag|is|has|lapses):)?(?:"([^"]*)"|(\S+))/gi
  for (const m of q.matchAll(re)) {
    const value = m[3] ?? m[4] ?? ''
    if (!value) continue
    terms.push({ kind: (m[2]?.toLowerCase() ?? 'text') as Term['kind'], value, neg: m[1] === '-' })
  }
  return terms
}

/** Expressão da busca: termos lado a lado = E; "or" = OU; parênteses agrupam; "-" nega. */
export type Expr = { op: 'term'; term: Term } | { op: 'and' | 'or'; items: Expr[] } | { op: 'not'; item: Expr }

export function parseExpr(q: string): Expr {
  const toks: string[] = []
  const re = /\s*(-?\(|\)|-?(?:[a-z]+:)?"[^"]*"|[^\s()]+)/giy
  let m: RegExpExecArray | null
  while ((m = re.exec(q)) && m[1]) toks.push(m[1])
  let i = 0
  const term = (tok: string): Expr => {
    const neg = tok.startsWith('-') && tok.length > 1
    const body = neg ? tok.slice(1) : tok
    const mm = /^(deck|tag|flag|is|has|lapses):(?:"([^"]*)"|(.*))$/i.exec(body)
    const t: Term = mm ? { kind: mm[1].toLowerCase() as Term['kind'], value: mm[2] ?? mm[3] ?? '', neg: false }
      : { kind: 'text', value: body.replace(/^"|"$/g, ''), neg: false }
    return neg ? { op: 'not', item: { op: 'term', term: t } } : { op: 'term', term: t }
  }
  const unary = (): Expr | null => {
    const tok = toks[i]
    if (tok === undefined || tok === ')') return null
    i++
    if (tok === '(' || tok === '-(') {
      const e = orExpr()
      if (toks[i] === ')') i++
      return tok === '-(' ? { op: 'not', item: e } : e
    }
    return term(tok)
  }
  const andExpr = (): Expr => {
    const items: Expr[] = []
    while (i < toks.length && toks[i] !== ')' && toks[i].toLowerCase() !== 'or') {
      const u = unary()
      if (!u) break
      items.push(u)
    }
    return items.length === 1 ? items[0] : { op: 'and', items }
  }
  const orExpr = (): Expr => {
    const items = [andExpr()]
    while (toks[i]?.toLowerCase() === 'or') { i++; items.push(andExpr()) }
    return items.length === 1 ? items[0] : { op: 'or', items }
  }
  const out: Expr[] = []
  while (i < toks.length) { out.push(orExpr()); if (toks[i] === ')') i++ }
  return out.length === 1 ? out[0] : { op: 'and', items: out }
}

export interface Collection { cards: Card[]; notes: Map<string, Note>; decks: Map<string, Deck>; notetypes: Map<string, Notetype> }

/** Nome do baralho dentro do caminho: "A::B" abrange "A::B" e "A::B::C". */
const underPath = (name: string, path: string) => {
  const n = fold(name), p = fold(path)
  return n === p || n.startsWith(p + '::')
}

export function cardState(c: Card): StateFilter {
  if (c.suspended) return 'suspended'
  if (c.state === 'new') return 'new'
  if (c.state === 'review') return 'review'
  return 'learning'
}

export function searchCards(col: Collection, query: string, filters: Filters, textOf: (n: Note) => string = noteSearchText, now: number = Date.now()): Card[] {
  const expr = parseExpr(query)
  const today = studyDay(now)
  const cache = new Map<string, string>()
  const text = (n: Note) => {
    let t = cache.get(n.id)
    if (t === undefined) { t = textOf(n); cache.set(n.id, t) }
    return t
  }
  const test = (c: Card, n: Note, kind: Term['kind'], value: string): boolean => {
    switch (kind) {
      case 'text': return text(n).includes(fold(value))
      case 'deck': return underPath(col.decks.get(c.deckId)?.name ?? '', value)
      case 'tag': return n.tags.some((t) => underPath(t, value))
      case 'flag': return c.flag === Number(value)
      case 'has': return fold(value) === 'link' ? !!n.link?.trim() : fold(value) === 'comentario' || fold(value) === 'comment' ? !!n.comment.trim() : false
      case 'lapses': return c.lapses >= Number(value)
      case 'is': {
        const v = fold(value)
        if (v === 'suspended' || v === 'suspenso') return c.suspended
        if (v === 'importante' || v === 'importantes' || v === 'star') return c.flag === 1
        if (v === 'due' || v === 'vencido') return !c.suspended && ((c.state === 'review' && c.dueDay !== null && c.dueDay <= today) || ((c.state === 'learning' || c.state === 'relearning') && c.dueAt !== null && studyDay(c.dueAt) <= today))
        if (v === 'claude') return n.claudeSeal
        const st = c.state === 'relearning' ? 'learning' : c.state
        return st === ({ novo: 'new', aprendendo: 'learning', learn: 'learning', revisao: 'review' } as Record<string, string>)[v] || st === v
      }
    }
  }
  return col.cards.filter((c) => {
    const n = col.notes.get(c.noteId)
    if (!n) return false
    if (filters.deck !== undefined && !test(c, n, 'deck', filters.deck)) return false
    if (filters.tag !== undefined && !test(c, n, 'tag', filters.tag)) return false
    if (filters.flag !== undefined && c.flag !== filters.flag) return false
    if (filters.state !== undefined && cardState(c) !== filters.state) return false
    if (filters.notetypeId !== undefined && n.notetypeId !== filters.notetypeId) return false
    const ev = (e: Expr): boolean => e.op === 'term' ? test(c, n, e.term.kind, e.term.value)
      : e.op === 'not' ? !ev(e.item) : e.op === 'and' ? e.items.every(ev) : e.items.some(ev)
    return ev(expr)
  })
}

/** Nome do tipo de cartão, como na coluna do Anki. */
export function cardTypeName(c: Card, nt: Notetype | undefined): string {
  if (!nt) return ''
  if (nt.kind === 'cloze' || nt.kind === 'image-occlusion') return `Cartão ${c.ord + 1}`
  return nt.templates[c.ord]?.name ?? `Cartão ${c.ord + 1}`
}

const DAY = 86_400_000
/** Dia de estudo → data local (o dia de estudo N começa às 4h do dia N). */
export function dayToDate(day: number): Date {
  const d = new Date(day * DAY + 12 * 3_600_000)
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}
const fmt = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`

/** Texto da coluna "A revisar": data, "Novo #12"; entre parênteses se suspenso (como no Anki). */
export function dueLabel(c: Card): string {
  let s: string
  if (c.state === 'new') s = `Novo #${c.newPosition ?? 0}`
  else if (c.state === 'review' && c.dueDay !== null) s = fmt(dayToDate(c.dueDay))
  else if (c.dueAt !== null) s = fmt(new Date(c.dueAt))
  else s = '—'
  return c.suspended || c.buried ? `(${s})` : s
}
/** Chave numérica para ordenar por vencimento: novos depois dos agendados, pela posição. */
export function dueKey(c: Card): number {
  if (c.state === 'new') return 1e9 + (c.newPosition ?? 0)
  if (c.state === 'review' && c.dueDay !== null) return c.dueDay
  if (c.dueAt !== null) return c.dueAt / DAY
  return 1e10
}

/** Campo de ordenação: primeiro campo (ou cabeçalho, na oclusão) em texto puro. */
export function sortField(n: Note, nt: Notetype | undefined): string {
  const i = nt?.kind === 'image-occlusion' ? 2 : 0
  const raw = (n.fields[i] ?? '').replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, '$1').replace(/\{\{s::([\s\S]*?)\}\}/g, '($1)').replace(/\(\*/g, '(').replace(/\/\*/g, '/')
  return plainText(raw) || (nt?.kind === 'image-occlusion' ? '[imagem]' : '')
}

/** Ords que o texto de omissão pede e que ainda não têm cartão. */
export function missingClozeOrds(src: string, existing: number[]): number[] {
  const have = new Set(existing)
  return clozeOrds(src).filter((o) => !have.has(o))
}

/** Texto da resposta do cartão, para a coluna "Resposta". */
export function answerText(c: Card, n: Note, nt: Notetype | undefined): string {
  const f = n.fields
  switch (nt?.kind) {
    case 'cloze': {
      const bodies = [...(f[0] ?? '').matchAll(/\{\{c(\d+)::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g)]
        .filter((m) => Number(m[1]) - 1 === c.ord).map((m) => plainText(m[2]))
      return bodies.join(' · ')
    }
    case 'substitution':
      return [...(f[0] ?? '').matchAll(/\{\{s::([\s\S]*?)\}\}/g)]
        .map((m) => plainText(m[1].split('/').find((o) => o.replace(/^(<[^>]*>)*/, '').startsWith('*'))?.replace(/\*/, '') ?? m[1].split('/')[0]))
        .join(' · ')
    case 'image-occlusion':
      return nt.extraFieldIndex !== undefined ? plainText(f[nt.extraFieldIndex] ?? '') : ''
    default:
      return plainText(f[1] ?? '')
  }
}
