import { renderOcclusion } from './occlusion'

const OCC = '{{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.1:oi=1}}<br>{{c2::image-occlusion:rect:left=.5:top=.6:width=.2:height=.1:oi=1}}'
const IMG = '<img src="exame 1%.png">'
const masks = (h: string) => h.match(/class="fc-io-mask[^"]*"/g) ?? []

test('oclusão oi=1: frente mostra todas as máscaras, ativa marcada', () => {
  const h = renderOcclusion(OCC, IMG, 0, 'front')
  expect(masks(h)).toEqual(['class="fc-io-mask active"', 'class="fc-io-mask"'])
  expect(h).toContain('left:10%;top:20%;width:30%;height:10%')
  expect(h).toContain(IMG)
})
test('oclusão sem oi: frente só com as máscaras ativas', () => {
  const h = renderOcclusion(OCC.replace(/:oi=1/g, ''), IMG, 0, 'front')
  expect(masks(h)).toEqual(['class="fc-io-mask active"'])
})
test('verso remove só a ativa', () => {
  const h = renderOcclusion(OCC, IMG, 0, 'back')
  expect(masks(h)).toEqual(['class="fc-io-mask"'])
})
