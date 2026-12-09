import { render } from '@testing-library/react'
import { ProvaMeta } from './ProvaMeta'

test('a primeira prova é a de origem e as outras ficam discretas', () => {
  const { container } = render(<ProvaMeta tags={['CM::PCR', 'Prova::SUS-SP::2025', 'Prova::FAMEMA-SP::2026', 'Prova::HRPP::2025']} />)
  expect(container.querySelector('.prova-origem')).toHaveTextContent('SUS-SP 2025')
  expect(container.querySelector('.prova-outras')).toHaveTextContent('também FAMEMA-SP 2026 · HRPP 2025')
})

test('só a prova de origem, sem a linha de outras', () => {
  const { container } = render(<ProvaMeta tags={['Prova::SUS-SP::2025']} />)
  expect(container.querySelector('.prova-origem')).toHaveTextContent('SUS-SP 2025')
  expect(container.querySelector('.prova-outras')).toBeNull()
})

test('sem prova, mantém o "cai no IAMSPE"', () => {
  const { container } = render(<ProvaMeta tags={['IAMSPE::alta']} />)
  expect(container).toHaveTextContent('cai no IAMSPE')
})
