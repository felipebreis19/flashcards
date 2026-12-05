import { describe, expect, it } from 'vitest'
import { act, render, screen, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { installBack, useBack } from './back'

function Panel({ name, onClose }: { name: string; onClose: () => void }) {
  useBack(true, onClose)
  return <div>{name}<button onClick={onClose}>fechar {name}</button></div>
}

function Demo() {
  const [screen, setScreen] = useState(false)
  const [sheet, setSheet] = useState(false)
  return (
    <div>
      <button onClick={() => setScreen(true)}>abrir tela</button>
      {screen && <Panel name="tela" onClose={() => { setScreen(false); setSheet(false) }} />}
      {screen && <button onClick={() => setSheet(true)}>abrir painel</button>}
      {sheet && <Panel name="painel" onClose={() => setSheet(false)} />}
    </div>
  )
}

const tick = () => act(() => new Promise((r) => setTimeout(r, 30)))
const back = async () => { await act(async () => { window.history.back() }); await tick() }

describe('voltar do celular', () => {
  it('fecha o último painel aberto, depois a tela, e não sai do app', async () => {
    installBack()
    render(<Demo />)
    fireEvent.pointerDown(document.body) // primeiro toque coloca a guarda
    const start = window.history.length
    fireEvent.click(screen.getByText('abrir tela'))
    fireEvent.click(screen.getByText('abrir painel'))
    await tick()
    expect(window.history.length).toBe(start + 2)

    await back()
    expect(screen.queryByText('painel')).toBeNull()
    expect(screen.getByText('tela')).toBeTruthy()

    await back()
    expect(screen.queryByText('tela')).toBeNull()

    // na tela inicial, o voltar recoloca a guarda: continua no app
    await back()
    expect(window.history.state?.fc).toBe('guard')
  })

  it('fechar pelo botão da tela tira o passo do histórico', async () => {
    installBack()
    render(<Demo />)
    fireEvent.click(screen.getByText('abrir tela'))
    await tick()
    expect(window.history.state?.fc).toBe('step')
    fireEvent.click(screen.getByText('fechar tela'))
    await tick()
    expect(window.history.state?.fc).not.toBe('step')
  })
})
