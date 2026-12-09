/** Tags de prova: `Prova::NOME::ANO` (ex.: Prova::FAMEMA-SP::2026). */

export const isProvaTag = (t: string) => {
  const parts = t.split('::')
  return parts[0].toLowerCase() === 'prova' && !!parts[1]
}

/** Tags `Prova::NOME::ANO` viram "NOME ANO" (ex.: Prova::FAMEMA-SP::2026 → "FAMEMA-SP 2026"). */
export function provaLabels(tags: string[]): string[] {
  const out: string[] = []
  for (const t of tags) {
    if (!isProvaTag(t)) continue
    const label = t.split('::').slice(1).join(' ').replace(/_/g, ' ')
    if (!out.includes(label)) out.push(label)
  }
  return out
}

/** Nomes de prova já usados nas tags (ex.: "FAMEMA-SP"), sem repetir. */
export function provaNames(tags: string[]): string[] {
  const out: string[] = []
  for (const t of tags) {
    if (!isProvaTag(t)) continue
    const name = t.split('::')[1]
    if (!out.some((x) => x.toLowerCase() === name.toLowerCase())) out.push(name)
  }
  return out
}

/**
 * Monta a tag a partir do que foi digitado. Aceita o texto colado da Medway
 * ("FAMEMA - SP - 2026 | R1"): tira o "| R1", acha o ano e junta o nome
 * ("FAMEMA-SP"). Reaproveita a grafia de uma prova que já existe.
 * Devolve null se faltar nome ou ano.
 */
export function makeProvaTag(nome: string, ano: string, existing: string[] = []): string | null {
  let n = nome.replace(/^\s*prova\s*::/i, '').split('|')[0]
  let a = ano.trim()
  if (!a) {
    const m = n.match(/(?:^|[\s\-:_])((?:19|20)\d{2})\s*$/)
    if (m) { a = m[1]; n = n.slice(0, m.index) }
  }
  n = n.replace(/::/g, ' ').trim()
    .replace(/\s*-\s*/g, '-')
    .replace(/[\s-]+$/, '')
    .replace(/\s+/g, '_')
  if (!n || !/^(19|20)\d{2}$/.test(a)) return null
  const same = provaNames(existing).find((x) => x.toLowerCase() === n.toLowerCase())
  return `Prova::${same ?? n}::${a}`
}
