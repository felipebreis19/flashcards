import { useState } from 'react'
import { HomeScreen } from './ui/HomeScreen'
import { StudyScreen } from './ui/StudyScreen'
import { SettingsScreen } from './ui/SettingsScreen'
import { StatsScreen } from './ui/StatsScreen'
import type { Scope } from './core/queue'

type Screen = { name: 'home' } | { name: 'study'; scope: Scope } | { name: 'settings' } | { name: 'stats' }

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const home = () => setScreen({ name: 'home' })
  if (screen.name === 'study') return <StudyScreen scope={screen.scope} onExit={home} />
  if (screen.name === 'settings') return <SettingsScreen onBack={home} />
  if (screen.name === 'stats') return <StatsScreen onBack={home} />
  return <HomeScreen onStudy={(scope) => setScreen({ name: 'study', scope })} onSettings={() => setScreen({ name: 'settings' })} onStats={() => setScreen({ name: 'stats' })} />
}
