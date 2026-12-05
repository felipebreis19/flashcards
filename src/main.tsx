import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './ui/theme.css'
import App from './App'
import { applyColorMode, loadSettings } from './ui/settings'

applyColorMode(loadSettings().colorMode)

// com a tela ampliada (pinça), um dedo deve mover a tela inteira, não só rolar o card
const vv = window.visualViewport
if (vv) {
  const mark = () => document.documentElement.toggleAttribute('data-zoomed', vv.scale > 1.01)
  vv.addEventListener('resize', mark)
  mark()
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
