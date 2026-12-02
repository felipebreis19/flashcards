import { db } from './db'

const urls = new Map<string, string>()

async function urlFor(name: string): Promise<string | null> {
  const cached = urls.get(name)
  if (cached) return cached
  const candidates = [name]
  try { candidates.push(decodeURIComponent(name)) } catch { /* nome com % solto */ }
  for (const c of candidates) {
    const f = await db.media.get(c)
    if (f) {
      const url = URL.createObjectURL(new Blob([f.data], { type: f.type }))
      urls.set(name, url)
      return url
    }
  }
  return null
}

/** Troca src="arquivo" das imagens pelas URLs locais guardadas no aparelho. */
export async function resolveMedia(html: string): Promise<string> {
  const re = /(<img\b[^>]*?\bsrc=)(["'])(.*?)\2/gi
  const found = [...html.matchAll(re)]
  if (!found.length) return html
  const resolved = await Promise.all(found.map((m) => urlFor(m[3])))
  let i = 0
  return html.replace(re, (all, pre: string, q: string) => {
    const url = resolved[i++]
    return url ? `${pre}${q}${url}${q}` : all
  })
}
