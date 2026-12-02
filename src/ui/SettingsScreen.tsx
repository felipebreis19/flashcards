import { useState } from 'react'
import { applyColorMode, loadSettings, saveSettings, type UiSettings } from './settings'
import { ImportScreen } from './ImportScreen'

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const [s, setS] = useState<UiSettings>(loadSettings)
  const update = (patch: Partial<UiSettings>) => {
    const next = { ...s, ...patch }
    setS(next); saveSettings(next); applyColorMode(next.colorMode)
  }
  const seg = <K extends keyof UiSettings>(key: K, options: [UiSettings[K], string][]) => (
    <div className="seg">
      {options.map(([v, label]) => <button key={String(v)} aria-pressed={s[key] === v} onClick={() => update({ [key]: v } as Partial<UiSettings>)}>{label}</button>)}
    </div>
  )
  return (
    <div className="settings">
      <div className="home-head"><h1>Ajustes</h1><button className="icon-btn" onClick={onBack} aria-label="Voltar">‹</button></div>
      <h2>Modo</h2>
      {seg('colorMode', [['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Escuro']])}
      <h2>Contador</h2>
      {seg('counterMode', [['numbers', 'Números'], ['remaining', 'Faltam']])}
      <h2>Barra de progresso</h2>
      {seg('showProgressBar', [[true, 'Visível'], [false, 'Oculta']])}
      <ImportScreen onDone={() => {}} />
    </div>
  )
}
