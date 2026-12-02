import { useEffect, useState } from 'react'
import { HomeScreen } from './ui/HomeScreen'
import { StudyScreen } from './ui/StudyScreen'
import { SettingsScreen } from './ui/SettingsScreen'
import { StatsScreen } from './ui/StatsScreen'
import { BrowseScreen } from './ui/BrowseScreen'
import { SyncBadge } from './ui/SyncBadge'
import { account, startSync } from './data/sync/service'
import type { Scope } from './core/queue'

type Screen = { name: 'home' } | { name: 'study'; scope: Scope } | { name: 'settings' } | { name: 'stats' } | { name: 'browse' }

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [version, setVersion] = useState(0)
  useEffect(() => startSync(), [])
  useEffect(() => account.subscribe(() => {
    const s = account.status()
    if (s.state === 'synced' && s.received) setVersion((v) => v + 1)
  }), [])
  const home = () => setScreen({ name: 'home' })
  const settings = () => setScreen({ name: 'settings' })
  if (screen.name === 'study') return <StudyScreen scope={screen.scope} onExit={home} />
  if (screen.name === 'settings') return <SettingsScreen onBack={home} account={account} />
  if (screen.name === 'stats') return <StatsScreen onBack={home} />
  if (screen.name === 'browse') return <BrowseScreen onBack={home} version={version} />
  return <HomeScreen version={version} badge={<SyncBadge account={account} onLogin={settings} />}
    onStudy={(scope) => setScreen({ name: 'study', scope })} onSettings={settings} onStats={() => setScreen({ name: 'stats' })} onBrowse={() => setScreen({ name: 'browse' })} />
}
