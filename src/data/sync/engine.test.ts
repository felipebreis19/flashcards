import { FcDb, type MediaFile } from '../db'
import { createSyncEngine } from './engine'
import { storageKey, storageName } from './supabaseRemote'
import type { SyncTable, SyncTypes } from './schema'
import { putAndEnqueue, putMediaAndEnqueue } from './outbox'
import { MemoryRemote } from '../../test/memoryRemote'
import { card, cfg, decks, note } from '../../test/fixtures'
import type { RevlogEntry } from '../../core/model'

let n = 0
const devices: FcDb[] = []
function device(): FcDb {
  const d = new FcDb(`dev-${++n}`)
  devices.push(d)
  return d
}
afterEach(async () => { for (const d of devices.splice(0)) { d.close(); await d.delete() } })

/** gravação local com fila, como o app faz */
const write = <T extends Exclude<SyncTable, 'media'>>(d: FcDb, table: T, rows: SyncTypes[T][]) => putAndEnqueue(table, rows, d)
const writeMedia = (d: FcDb, f: MediaFile) => putMediaAndEnqueue([f], d)
const rev = (id: number, cardId: string): RevlogEntry => ({ id, cardId, ease: 3, ivl: 1, lastIvl: 0, ease_factor: 2500, timeMs: 1000, kind: 'review' })

async function seedCollection(d: FcDb) {
  await write(d, 'decks', decks)
  await write(d, 'deckConfigs', [cfg])
  await write(d, 'notes', [note('n-a'), note('n-b')])
  await write(d, 'cards', [card('a'), card('b')])
}

test('card respondido offline nos dois aparelhos: os dois revlogs sobem e vence a resposta mais recente', async () => {
  const remote = new MemoryRemote()
  const A = device(), B = device()
  await seedCollection(A)
  await createSyncEngine({ db: A, remote }).sync()
  await createSyncEngine({ db: B, remote }).sync()

  await write(A, 'cards', [card('a', { reps: 1, ivl: 3, mtime: 10 })]); await write(A, 'revlog', [rev(10, 'a')])
  await write(B, 'cards', [card('a', { reps: 1, ivl: 7, mtime: 20 })]); await write(B, 'revlog', [rev(20, 'a')])

  const ea = createSyncEngine({ db: A, remote }), eb = createSyncEngine({ db: B, remote })
  await ea.sync(); await eb.sync(); await ea.sync()

  expect(remote.rows('revlog')).toHaveLength(2)
  for (const d of [A, B]) {
    expect(await d.revlog.count()).toBe(2)
    expect((await d.cards.get('a'))?.ivl).toBe(7)
    expect(await d.outbox.count()).toBe(0)
  }
  expect(remote.rows('cards').find((r) => r.id === 'a')?.ivl).toBe(7)
})

test('mesma situação, ordem inversa: o aparelho com a resposta antiga cede e guarda a sua no histórico', async () => {
  const remote = new MemoryRemote()
  const A = device(), B = device()
  await seedCollection(A)
  await createSyncEngine({ db: A, remote }).sync()
  await createSyncEngine({ db: B, remote }).sync()
  await write(A, 'cards', [card('a', { ivl: 3, mtime: 10 })])
  await write(B, 'cards', [card('a', { ivl: 7, mtime: 20 })])
  await createSyncEngine({ db: B, remote }).sync()
  await createSyncEngine({ db: A, remote }).sync()
  expect((await A.cards.get('a'))?.ivl).toBe(7)
  expect((await A.noteHistory.where('key').equals('a').toArray()).map((h) => h.data.ivl)).toEqual([3])
  expect(remote.rows('cards').find((r) => r.id === 'a')?.ivl).toBe(7)
})

test('nota editada nos dois aparelhos: vence o mtime maior e a perdedora fica no note_history', async () => {
  const remote = new MemoryRemote()
  const A = device(), B = device()
  await seedCollection(A)
  await createSyncEngine({ db: A, remote }).sync()
  await createSyncEngine({ db: B, remote }).sync()
  await write(A, 'notes', [note('n-a', [], { fields: ['frente A', 'verso'], mtime: 30 })])
  await write(B, 'notes', [note('n-a', [], { fields: ['frente B', 'verso'], mtime: 25 })])
  await createSyncEngine({ db: A, remote }).sync()
  await createSyncEngine({ db: B, remote }).sync()
  await createSyncEngine({ db: A, remote }).sync()
  for (const d of [A, B]) expect((await d.notes.get('n-a'))?.fields[0]).toBe('frente A')
  const lost = remote.rows('noteHistory').filter((h) => h.key === 'n-a').map((h) => (h.data as { fields: string[] }).fields[0])
  expect(lost).toEqual(['frente B'])
  expect((await A.noteHistory.where('key').equals('n-a').toArray()).map((h) => (h.data.fields as string[])[0])).toEqual(['frente B'])
})

test('a conexão cai no meio do envio: nada sai da fila sem confirmação do servidor', async () => {
  const remote = new MemoryRemote()
  const A = device()
  await write(A, 'notes', [note('n1'), note('n2'), note('n3')])
  remote.pushesBeforeFailure = 1
  const e = createSyncEngine({ db: A, remote, batchSize: 1 })
  const st = await e.sync()
  expect(st.state).toBe('offline')
  expect(remote.rows('notes')).toHaveLength(1)
  expect(await A.outbox.count()).toBe(2)
  remote.pushesBeforeFailure = null
  expect((await e.sync()).state).toBe('synced')
  expect(remote.rows('notes')).toHaveLength(3)
  expect(await A.outbox.count()).toBe(0)
})

test('aparelho novo baixa tudo, imagens incluídas, sem duplicar ao sincronizar de novo', async () => {
  const remote = new MemoryRemote()
  const A = device(), B = device()
  await seedCollection(A)
  await write(A, 'revlog', [rev(1, 'a'), rev(2, 'b')])
  await writeMedia(A, { name: 'exame 1 ação.png', data: new Uint8Array([1, 2, 3]).buffer, type: 'image/png' })
  await createSyncEngine({ db: A, remote }).sync()

  const eb = createSyncEngine({ db: B, remote, pageSize: 1 })
  await eb.sync(); await eb.sync()
  expect(await B.cards.count()).toBe(2)
  expect(await B.notes.count()).toBe(2)
  expect(await B.decks.count()).toBe(3)
  expect(await B.revlog.count()).toBe(2)
  const img = await B.media.get('exame 1 ação.png')
  expect(new Uint8Array(img!.data)).toEqual(new Uint8Array([1, 2, 3]))
  expect(img!.type).toBe('image/png')
  expect(await B.outbox.count()).toBe(0)
})

test('revlog enviado duas vezes fica uma vez só na nuvem', async () => {
  const remote = new MemoryRemote()
  const A = device()
  await write(A, 'revlog', [rev(5, 'a')])
  const e = createSyncEngine({ db: A, remote })
  await e.sync()
  await write(A, 'revlog', [rev(5, 'a')])
  await e.sync()
  expect(remote.rows('revlog')).toHaveLength(1)
})

test('sem login: status "signed-out" e a fila fica intacta', async () => {
  const remote = new MemoryRemote(); remote.signedIn = false
  const A = device()
  await write(A, 'notes', [note('n1')])
  const st = await createSyncEngine({ db: A, remote }).sync()
  expect(st).toMatchObject({ state: 'signed-out', pending: 1 })
})

test('sessão expirada depois de já ter sincronizado: pede login de novo sem perder a fila', async () => {
  const remote = new MemoryRemote()
  const A = device()
  const e = createSyncEngine({ db: A, remote })
  await e.sync()
  remote.signedIn = false
  await write(A, 'notes', [note('n1')])
  expect(await e.sync()).toMatchObject({ state: 'needs-login', pending: 1 })
  remote.signedIn = true
  expect(await e.sync()).toMatchObject({ state: 'synced', pending: 0 })
})

test('nome de imagem com espaço e acento vira chave segura do Storage e volta igual', () => {
  for (const name of ['exame 1 ação.png', 'Captura de Tela 2026-12-02 às 10.15.png', 'a%20b.jpg', 'ç~^´`.gif']) {
    const key = storageKey('uid-1', name)
    expect(key.startsWith('uid-1/')).toBe(true)
    expect(key.slice(6)).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(storageName(key)).toBe(name)
  }
})

test('o progresso do envio é informado em lotes', async () => {
  const remote = new MemoryRemote()
  const A = device()
  await write(A, 'cards', Array.from({ length: 5 }, (_, i) => card('c' + i)))
  const seen: string[] = []
  const e = createSyncEngine({ db: A, remote, batchSize: 2 })
  e.subscribe((s) => { if (s.progress) seen.push(`${s.progress.done}/${s.progress.total}`) })
  await e.sync()
  expect(seen).toEqual(['0/5', '2/5', '4/5', '5/5'])
})

test('o status informa quantas linhas chegaram de outros aparelhos', async () => {
  const remote = new MemoryRemote()
  const A = device(), B = device()
  await seedCollection(A)
  expect((await createSyncEngine({ db: A, remote }).sync()).received).toBe(0)
  const eb = createSyncEngine({ db: B, remote })
  expect((await eb.sync()).received).toBe(8)
  expect((await eb.sync()).received).toBe(0)
})

test('uma imagem que não baixa não trava o envio das revisões', async () => {
  const remote = new MemoryRemote()
  const A = device(), B = device()
  await writeMedia(A, { name: 'quebrada.png', data: new Uint8Array([1]).buffer, type: 'image/png' })
  await createSyncEngine({ db: A, remote }).sync()
  remote.files.delete('quebrada.png')
  await write(B, 'revlog', [rev(77, 'a')])
  const st = await createSyncEngine({ db: B, remote }).sync()
  expect(remote.rows('revlog')).toHaveLength(1)
  expect(st.pending).toBe(0)
  expect(await B.media.get('quebrada.png')).toBeUndefined()
  remote.files.set('quebrada.png', new Uint8Array([1]).buffer)
  await createSyncEngine({ db: B, remote }).sync()
  expect(await B.media.get('quebrada.png')).toBeTruthy()
})

test('erro no download não impede o envio da fila', async () => {
  const remote = new MemoryRemote()
  const A = device()
  await write(A, 'notes', [note('n1')])
  remote.pull = async () => { throw new Error('500 do servidor') }
  const st = await createSyncEngine({ db: A, remote }).sync()
  expect(remote.rows('notes')).toHaveLength(1)
  expect(st.state).toBe('error')
  expect(st.pending).toBe(0)
})

test('o cursor avança a cada página: queda no meio do download não recomeça do zero', async () => {
  const remote = new MemoryRemote()
  const A = device(), B = device()
  await write(A, 'revlog', Array.from({ length: 5 }, (_, i) => rev(100 + i, 'a')))
  await createSyncEngine({ db: A, remote }).sync()
  const pull = remote.pull.bind(remote)
  let calls = 0
  remote.pull = async (t, after, limit) => {
    if (t === 'revlog' && ++calls === 3) throw new TypeError('Failed to fetch')
    return pull(t, after, limit)
  }
  await createSyncEngine({ db: B, remote, pageSize: 2 }).sync()
  const seen: (string | null)[] = []
  remote.pull = async (t, after, limit) => { if (t === 'revlog') seen.push(after); return pull(t, after, limit) }
  await createSyncEngine({ db: B, remote, pageSize: 2 }).sync()
  expect(seen[0]).not.toBeNull()
  expect(await B.revlog.count()).toBe(5)
})

test('"received" volta a zero quando começa uma nova sincronização', async () => {
  const remote = new MemoryRemote()
  const A = device(), B = device()
  await seedCollection(A)
  await createSyncEngine({ db: A, remote }).sync()
  const eb = createSyncEngine({ db: B, remote })
  await eb.sync()
  const states: (number | undefined)[] = []
  eb.subscribe((s) => states.push(s.received))
  await eb.sync()
  expect(states.every((r) => !r)).toBe(true)
})
