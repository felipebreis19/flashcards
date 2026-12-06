import { describe, expect, it } from 'vitest'
import { addPeekButtons } from './peek'
import { zoomHtmlFrom } from './ZoomViewer'

const fig = '<div class="fc-io"><img src="a.png"><div class="fc-io-mask" style="left:1%"></div></div>'

describe('ver imagem sem ocultações', () => {
  it('põe o botão logo depois da figura que ainda tem retângulos', () => {
    const out = addPeekButtons('<p>x</p>' + fig)
    const d = document.createElement('div'); d.innerHTML = out
    const btn = d.querySelector('.fc-io-peek')!
    expect(btn).toBeTruthy()
    expect(btn.previousElementSibling?.classList.contains('fc-io')).toBe(true)
    expect(d.querySelector('.fc-io .fc-io-peek')).toBeNull()
  })
  it('não põe botão quando não sobrou nenhum retângulo', () => {
    const plain = '<div class="fc-io"><img src="a.png"></div>'
    expect(addPeekButtons(plain)).toBe(plain)
  })
  it('a ampliação sai sem os retângulos quando pedido', () => {
    const d = document.createElement('div'); d.innerHTML = fig
    const img = d.querySelector('img')!
    expect(zoomHtmlFrom(img)).toContain('fc-io-mask')
    expect(zoomHtmlFrom(img, true)).not.toContain('fc-io-mask')
  })
})
