import { onLocalChange } from './outbox'

/** Liga a sincronização automática: ao abrir, ao voltar a rede ou a tela, a cada 60 s e 2 s depois de cada mudança. */
export function startAutoSync(engine: { sync(): Promise<unknown> }, { intervalMs = 60_000, debounceMs = 2_000 } = {}): () => void {
  const run = () => { void engine.sync() }
  let pending: ReturnType<typeof setTimeout> | undefined
  const onChange = () => {
    clearTimeout(pending)
    pending = setTimeout(run, debounceMs)
  }
  const onVisible = () => { if (document.visibilityState === 'visible') run() }
  const offChange = onLocalChange(onChange)
  window.addEventListener('online', run)
  document.addEventListener('visibilitychange', onVisible)
  const timer = setInterval(run, intervalMs)
  run()
  return () => {
    offChange()
    clearTimeout(pending)
    clearInterval(timer)
    window.removeEventListener('online', run)
    document.removeEventListener('visibilitychange', onVisible)
  }
}
