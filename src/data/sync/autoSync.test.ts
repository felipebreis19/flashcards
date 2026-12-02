import { startAutoSync } from './autoSync'
import { notifyLocalChange } from './outbox'

function fakeEngine() {
  const e = { calls: 0, sync: async () => { e.calls++; return {} as never } }
  return e
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('sincroniza ao abrir e a cada 60 s', async () => {
  const e = fakeEngine()
  const stop = startAutoSync(e)
  expect(e.calls).toBe(1)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(e.calls).toBe(2)
  stop()
  await vi.advanceTimersByTimeAsync(120_000)
  expect(e.calls).toBe(2)
})

test('várias mudanças seguidas geram um envio só, 2 s depois da última', async () => {
  const e = fakeEngine()
  const stop = startAutoSync(e)
  notifyLocalChange(); await vi.advanceTimersByTimeAsync(1000)
  notifyLocalChange(); await vi.advanceTimersByTimeAsync(1999)
  expect(e.calls).toBe(1)
  await vi.advanceTimersByTimeAsync(1)
  expect(e.calls).toBe(2)
  stop()
})

test('sincroniza quando a conexão volta e quando o app volta para a tela', async () => {
  const e = fakeEngine()
  const stop = startAutoSync(e)
  window.dispatchEvent(new Event('online'))
  expect(e.calls).toBe(2)
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
  expect(e.calls).toBe(3)
  stop()
})
