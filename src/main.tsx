import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './ui/theme.css'
import App from './App'
import { applyColorMode, loadSettings } from './ui/settings'

applyColorMode(loadSettings().colorMode)
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
