import { render } from '@testing-library/react'
import { Bars } from './charts'

test('barras são blocos com altura proporcional e nunca passam da base', () => {
  const { container } = render(<Bars values={[1, 0, 300]} labels={['a', 'b', 'c']} ariaLabel="x" />)
  const bars = [...container.querySelectorAll<HTMLElement>('.bar')]
  expect(bars).toHaveLength(3)
  const h = bars.map((b) => parseFloat(b.style.height))
  expect(h[0]).toBeGreaterThan(0)
  expect(h[1]).toBe(0)
  expect(h[2]).toBe(100)
})
