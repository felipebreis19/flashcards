type Token = { t: 'text'; s: string } | { t: 'sub'; options: string[]; correct: number }

/** Divide por "/" fora de tags HTML e não escapado com "\". */
function splitOptions(body: string): string[] {
  const out: string[] = []
  let cur = '', inTag = false
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (ch === '\\' && body[i + 1] === '/') { cur += '/'; i++; continue }
    if (ch === '<') inTag = true
    else if (ch === '>') inTag = false
    if (ch === '/' && !inTag) { out.push(cur); cur = '' } else cur += ch
  }
  out.push(cur)
  return out
}

function tokenize(src: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < src.length) {
    const start = src.indexOf('{{s::', i)
    if (start < 0) { tokens.push({ t: 'text', s: src.slice(i) }); break }
    const end = src.indexOf('}}', start + 5)
    if (end < 0) { tokens.push({ t: 'text', s: src.slice(i) }); break }
    if (start > i) tokens.push({ t: 'text', s: src.slice(i, start) })
    const raw = splitOptions(src.slice(start + 5, end))
    let correct = raw.findIndex((o) => o.replace(/^(<[^>]*>)*/, '').startsWith('*') || o.startsWith('*'))
    if (correct < 0) correct = 0
    const options = raw.map((o) => o.replace(/^((?:<[^>]*>)*)\*/, '$1'))
    tokens.push({ t: 'sub', options, correct })
    i = end + 2
  }
  return tokens
}

const SEP = '<span class="fc-sub-sep">/</span>'
const WORD_END = /[\p{L}\p{M}-]+$/u
const WORD_START = /^[\p{L}\p{M}-]+/u

export function renderSubstitution(src: string, side: 'front' | 'back'): string {
  const tokens = tokenize(src)
  if (side === 'front') {
    return tokens.map((tk) => {
      if (tk.t === 'text') return tk.s
      const nonEmpty = tk.options.filter((o) => o.trim() !== '')
      const inner = nonEmpty.length < tk.options.length ? `(${nonEmpty.join(' / ')})` : tk.options.join(SEP)
      return `<span class="fc-sub">${inner}</span>`
    }).join('')
  }
  const parts = tokens.map((tk) => (tk.t === 'text' ? tk.s : ''))
  const out: string[] = []
  tokens.forEach((tk, idx) => {
    if (tk.t === 'text') return
    let before = '', after = ''
    const prev = idx - 1, next = idx + 1
    if (prev >= 0 && tokens[prev].t === 'text') {
      const m = parts[prev].match(WORD_END)
      if (m) { before = m[0]; parts[prev] = parts[prev].slice(0, -before.length) }
    }
    if (next < tokens.length && tokens[next].t === 'text') {
      const m = parts[next].match(WORD_START)
      if (m) { after = m[0]; parts[next] = parts[next].slice(after.length) }
    }
    out[idx] = `<span class="fc-resolved">${before}${tk.options[tk.correct]}${after}</span>`
  })
  return tokens.map((tk, idx) => (tk.t === 'text' ? parts[idx] : out[idx])).join('')
}
