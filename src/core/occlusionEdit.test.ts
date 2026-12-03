import { occlusionOrds, parseOcclusionShapes, serializeOcclusionShapes } from './occlusionEdit'

const SRC = '{{c1::image-occlusion:rect:left=.2794:top=.2414:width=.6946:height=.1865:oi=1}}<br>{{c2::image-occlusion:polygon:points=.1,.1 .3,.1 .2,.4:oi=1}}'

test('lê retângulos e polígonos; grava de volta sem mexer no que não foi editado', () => {
  const s = parseOcclusionShapes(SRC)
  expect(s[0]).toMatchObject({ group: 1, left: 0.2794, top: 0.2414, width: 0.6946, height: 0.1865, hideAll: true })
  expect(s[1].raw).toContain('polygon')
  expect(serializeOcclusionShapes(s)).toBe(SRC)
  expect(occlusionOrds(SRC)).toEqual([0, 1])
})

test('retângulo novo/mexido vira texto no formato do Anki, com 4 casas e limitado à imagem', () => {
  const out = serializeOcclusionShapes([{ group: 3, left: 0.123456, top: -0.2, width: 1.5, height: 0.05, hideAll: false }])
  expect(out).toBe('{{c3::image-occlusion:rect:left=.1235:top=0:width=1:height=.05:oi=0}}')
  expect(occlusionOrds(out + '<br>' + out)).toEqual([2])
})
