import { useEffect, useState } from 'react'
import { db } from '../data/db'
import { importBundle } from '../data/importBundle'

export function ImportScreen({ onDone }: { onDone: () => void }) {
  const [hasData, setHasData] = useState<boolean | null>(null)
  const [armed, setArmed] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => { db.notes.count().then((n) => setHasData(n > 0)) }, [])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setStatus('Importando…')
    try {
      const r = await importBundle(file, (p) => setStatus(`Importando… ${Math.round(p * 100)}%`))
      setStatus(`Pronto: ${r.cards} cards, ${r.notes} notas, ${r.media} imagens.`)
      onDone()
    } catch (e) {
      setStatus(`Não deu para importar. ${(e as Error).message}`)
    }
  }

  if (hasData === null) return null
  const canPick = !hasData || confirmed
  return (
    <section className="import">
      <h2>Importar coleção do Anki</h2>
      <p className="mute">Use o pacote de migração (bundle.zip). A coleção atual deste aparelho é substituída.</p>
      {hasData && !confirmed && (
        armed
          ? <button className="danger" onClick={() => setConfirmed(true)}>Confirmar substituição</button>
          : <button onClick={() => setArmed(true)}>Substituir coleção</button>
      )}
      {(canPick || armed) && (
        <label className="file">
          <span>Arquivo do pacote</span>
          <input aria-label="Arquivo do pacote" type="file" accept=".zip" disabled={!canPick} onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  )
}
