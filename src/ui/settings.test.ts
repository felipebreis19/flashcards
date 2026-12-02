import { loadSettings, saveSettings, applyColorMode } from './settings'

test('padrões quando não há nada salvo', () => {
  localStorage.clear()
  expect(loadSettings()).toEqual({ colorMode: 'system', counterMode: 'numbers', showProgressBar: true })
})
test('salva e recarrega', () => {
  saveSettings({ colorMode: 'dark', counterMode: 'remaining', showProgressBar: false })
  expect(loadSettings().counterMode).toBe('remaining')
})
test('JSON corrompido volta ao padrão', () => {
  localStorage.setItem('fc.settings', '{oops')
  expect(loadSettings().colorMode).toBe('system')
})
test('applyColorMode dark marca o html', () => {
  applyColorMode('dark')
  expect(document.documentElement.dataset.mode).toBe('dark')
})
