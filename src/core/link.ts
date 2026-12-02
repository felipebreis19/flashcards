/** Link seguro para abrir: só http(s); "app.medway.com.br/…" ganha https://. Vazio se não for um link. */
export function safeLink(raw: string | undefined): string {
  const v = (raw ?? '').trim()
  if (!v) return ''
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`
  try {
    const u = new URL(withScheme)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''
  } catch { return '' }
}

/** Rótulo curto: "medway.com.br" etc. */
export function linkHost(url: string): string {
  try { return new URL(url).hostname.replace(/^(www|app)\./, '') } catch { return '' }
}
