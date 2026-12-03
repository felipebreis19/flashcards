import { useEffect, useState } from 'react'
import { db } from '../data/db'
import { setDesiredRetention } from '../data/study'
import { applyColorMode, loadSettings, saveSettings, type UiSettings } from './settings'
import { ImportScreen } from './ImportScreen'
import { AccountScreen } from './AccountScreen'
import type { AccountApi } from '../data/sync/service'

export function SettingsScreen({ onBack, account }: { onBack: () => void; account?: AccountApi }) {
  const [s, setS] = useState<UiSettings>(loadSettings)
  const [retention, setRetention] = useState<number | null>(null)
  useEffect(() => { db.deckConfigs.toArray().then((c) => setRetention(c[0]?.desiredRetention ?? 0.9)) }, [])
  const pickRetention = async (r: number) => { setRetention(r); await setDesiredRetention(r) }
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
      {account && <AccountScreen account={account} />}
      <h2>Modo</h2>
      {seg('colorMode', [['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Escuro']])}
      <h2>Contador</h2>
      {seg('counterMode', [['numbers', 'Números'], ['remaining', 'Faltam']])}
      <h2>Barra de progresso</h2>
      {seg('showProgressBar', [[true, 'Visível'], [false, 'Oculta']])}
      <h2>Botões de resposta</h2>
      {seg('gradeButtons', [[2, 'Errei / Acertei'], [4, 'Quatro botões']])}
      <h2>Comentário no verso</h2>
      {seg('alwaysShowComment', [[true, 'Sempre aberto'], [false, 'Abrir com um toque']])}
      <h2>Link da questão no verso</h2>
      {seg('alwaysShowLink', [[true, 'Sempre aberto'], [false, 'Abrir com um toque']])}
      <h2>Retenção desejada</h2>
      <div className="seg">
        {[0.85, 0.9, 0.95].map((r) => <button key={r} aria-pressed={retention === r} onClick={() => pickRetention(r)}>{Math.round(r * 100)}%</button>)}
      </div>
      <p className="mute">Quanto maior, mais revisões por dia. 90% é o equilíbrio recomendado.</p>
      <ImportScreen onDone={() => {}} />
      <p className="mute version">Versão do app: {typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'desenvolvimento'}</p>
    </div>
  )
}
