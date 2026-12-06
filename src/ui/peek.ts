/** Classe do card-body que esconde as ocultações da imagem (verso da oclusão). */
export const PEEK_CLASS = 'peek'

const EYE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>'

/**
 * No verso, coloca logo abaixo de cada imagem de oclusão que ainda tem retângulos
 * um botão para ver a imagem sem as ocultações. Fica fora da figura para não
 * mexer na posição (em %) dos retângulos.
 */
export function addPeekButtons(html: string): string {
  if (!html.includes('fc-io-mask')) return html
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  doc.querySelectorAll('.fc-io').forEach((fig) => {
    if (!fig.querySelector('.fc-io-mask')) return
    const btn = doc.createElement('button')
    btn.type = 'button'
    btn.className = 'fc-io-peek'
    btn.innerHTML = `${EYE}<span class="peek-show">Ver sem ocultações</span><span class="peek-hide">Ocultar de novo</span>`
    fig.after(btn)
  })
  return doc.body.innerHTML
}
