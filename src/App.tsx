import { useEffect, useRef, useState } from 'react'
import { HomeScreen } from './ui/HomeScreen'
import { StudyScreen } from './ui/StudyScreen'
import { SettingsScreen } from './ui/SettingsScreen'
import { StatsScreen } from './ui/StatsScreen'
import { BrowseScreen } from './ui/BrowseScreen'
import { AddScreen } from './ui/AddScreen'
import { SyncBadge } from './ui/SyncBadge'
import { account, startSync } from './data/sync/service'
import type { Scope } from './core/queue'
import { installBack, useBack } from './ui/back'

type Screen = { name: 'home' } | { name: 'study'; scope: Scope } | { name: 'settings' } | { name: 'stats' } | { name: 'browse' } | { name: 'add' }

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [version, setVersion] = useState(0)
  useEffect(() => startSync(), [])
  useEffect(() => installBack(), [])
  const seen = useRef(0)
  const [acct, setAcct] = useState(account.status().state)
  useEffect(() => account.subscribe(() => {
    // recarrega as telas quando chega algo novo, inclusive no meio da sincronização (cards antes das imagens)
    setAcct(account.status().state)
    const r = account.status().received ?? 0
    if (r && r !== seen.current) setVersion((v) => v + 1)
    seen.current = r
  }), [])
  const home = () => setScreen({ name: 'home' })
  const settings = () => setScreen({ name: 'settings' })
  // voltar do celular: volta para a tela anterior em vez de sair do app
  useBack(screen.name !== 'home', home)
  if (screen.name === 'study') return <StudyScreen scope={screen.scope} onExit={home} />
  if (screen.name === 'settings') return <SettingsScreen onBack={home} account={account} />
  if (screen.name === 'stats') return <StatsScreen onBack={home} />
  if (screen.name === 'add') return <AddScreen onBack={home} />
  if (screen.name === 'browse') return <BrowseScreen onBack={home} version={version} />
  const homeAccount = acct === 'signed-out' || acct === 'needs-login' ? 'signed-out' : acct === 'syncing' ? 'syncing' : 'signed-in'
  return <HomeScreen version={version} account={homeAccount} onAdd={() => setScreen({ name: 'add' })} badge={<SyncBadge account={account} onLogin={settings} />}
    onStudy={(scope) => setScreen({ name: 'study', scope })} onSettings={settings} onStats={() => setScreen({ name: 'stats' })} onBrowse={() => setScreen({ name: 'browse' })} />
}
