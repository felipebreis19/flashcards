import { studyDay } from './days'

const at = (iso: string) => new Date(iso).getTime()

test('3h59 ainda é o dia anterior; 4h00 é o novo dia', () => {
  const meioDia = studyDay(at('2026-12-02T12:00:00-03:00'))
  expect(studyDay(at('2026-12-03T03:59:00-03:00'))).toBe(meioDia)
  expect(studyDay(at('2026-12-03T04:00:00-03:00'))).toBe(meioDia + 1)
})

test('dia de estudo conta dias desde 1970 no fuso local', () => {
  expect(studyDay(at('1970-01-02T12:00:00-03:00'))).toBe(1)
})
