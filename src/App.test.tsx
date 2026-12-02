import { render, screen } from '@testing-library/react'
import App from './App'

test('mostra a tela inicial de baralhos', () => {
  render(<App />)
  expect(screen.getByText('Baralhos')).toBeInTheDocument()
})
