// Ensaio com a coleção real. Roda só com REHEARSAL_BUNDLE e REHEARSAL_COUNTS definidos.
import { readFileSync } from 'node:fs'
import { db } from '../data/db'
import { importBundle } from '../data/importBundle'
import { inScope, type Scope } from '../core/queue'
import { studyDay } from '../core/days'
import { renderCard } from '../core/render'

const bundlePath = process.env.REHEARSAL_BUNDLE
const countsPath = process.env.REHEARSAL_COUNTS
const run = bundlePath && countsPath ? test : test.skip

run('coleção real: contagens, vencidos e renderização', async () => {
  const buf = readFileSync(bundlePath!)
  const r = await importBundle(new Blob([buf]))
  const anki = JSON.parse(readFileSync(countsPath!, 'utf8')) as Record<string, number>
  const [cards, notes, decks, nts] = await Promise.all([db.cards.toArray(), db.notes.toArray(), db.decks.toArray(), db.notetypes.toArray()])
  const noteMap = new Map(notes.map((n) => [n.id, n]))
  const deckName = new Map(decks.map((d) => [d.id, d.name]))
  const ntMap = new Map(nts.map((t) => [t.id, t]))
  const today = studyDay(Date.now())
  const dueReviews = (scope: Scope) => cards.filter((c) => c.state === 'review' && !c.suspended && !c.buried && (c.dueDay ?? Infinity) <= today
    && inScope(noteMap.get(c.noteId), deckName.get(c.deckId), scope)).length
  const report = {
    importado: r,
    go: [dueReviews({ kind: 'deck', deckName: '🏆 Cards do Sucesso::3 🤰 Ginecologia e Obstetrícia' }), anki['deck:"🏆 Cards do Sucesso::3 🤰 Ginecologia e Obstetrícia"']],
    tagGO: [dueReviews({ kind: 'tag', tag: 'GO::Obstetrícia' }), anki['tag:GO::Obstetrícia']],
    raiz: [dueReviews({ kind: 'deck', deckName: '🏆 Cards do Sucesso' }), anki['deck:"🏆 Cards do Sucesso"']],
    selo: notes.filter((n) => n.claudeSeal).length,
  }
  let renderErrors = 0, emptyFronts = 0
  const samples: Record<string, string> = {}
  for (const c of cards) {
    const n = noteMap.get(c.noteId)!, t = ntMap.get(n.notetypeId)!
    try {
      const f = renderCard(n, t, c.ord, 'front'), b = renderCard(n, t, c.ord, 'back')
      if (!f.replace(/<[^>]*>/g, '').trim() && !f.includes('<img')) emptyFronts++
      if (!samples[t.name]) samples[t.name] = (f.slice(0, 160) + ' ⟶ ' + b.slice(0, 160)).replace(/\s+/g, ' ')
    } catch { renderErrors++ }
  }
  (await import('node:fs')).writeFileSync(process.env.REHEARSAL_OUT ?? '/tmp/rehearsal.json', JSON.stringify({ ...report, renderErrors, emptyFronts, samples }, null, 1))
  expect(report.go[0]).toBe(report.go[1])
  expect(report.tagGO[0]).toBe(report.tagGO[1])
  expect(report.raiz[0]).toBe(report.raiz[1])
  expect(renderErrors).toBe(0)
}, 60_000)
