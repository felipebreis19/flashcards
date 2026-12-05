import { useEffect, useRef } from 'react'

/**
 * Botão "voltar" do celular dentro do app.
 *
 * Cada tela ou painel aberto (procurar, estudo, editor, prévia, zoom…) registra um passo no
 * histórico do navegador com `useBack(aberto, fechar)`. O voltar do celular fecha o último
 * aberto. Na tela inicial, o voltar não sai do app: um "degrau de guarda" é recolocado.
 *
 * As entradas do histórico são todas iguais; só importa a quantidade. Por isso, quando algo
 * fecha por um botão da tela (e não pelo voltar), o excesso é retirado de uma vez com go(-n).
 */

interface Entry { cb: { current: () => void }; done: boolean }

const stack: Entry[] = []
let depth = 0 // passos acima da guarda que o app colocou no histórico
let ignore = 0 // popstate causados pelo próprio app
let scheduled = false
let installed = false

export function installBack() {
  if (installed || typeof window === 'undefined' || !window.history?.pushState) return
  installed = true
  // a guarda entra no primeiro toque: o Chrome pula, no voltar, passos criados sem interação.
  // O toque (captura) vem antes do clique que abre qualquer tela, então ela fica por baixo.
  let guarded = false
  const guard = () => {
    window.removeEventListener('pointerdown', guard, true)
    window.removeEventListener('keydown', guard, true)
    if (guarded || depth > 0) return
    guarded = true
    window.history.pushState({ fc: 'guard' }, '')
  }
  window.addEventListener('pointerdown', guard, true)
  window.addEventListener('keydown', guard, true)
  window.addEventListener('popstate', () => {
    if (ignore > 0) { ignore--; return }
    if (depth > 0) depth--
    const top = stack.pop()
    if (top) { top.done = true; top.cb.current(); return }
    // tela inicial: recoloca a guarda para não sair do app
    if (guarded) window.history.pushState({ fc: 'guard' }, '')
  })
}

function sync() {
  if (scheduled) return
  scheduled = true
  queueMicrotask(() => {
    scheduled = false
    const extra = depth - stack.length
    if (extra > 0) { depth -= extra; ignore++; window.history.go(-extra) }
  })
}

/** Enquanto `active` for verdadeiro, o voltar do celular chama `onBack` em vez de sair. */
export function useBack(active: boolean, onBack: () => void) {
  const cb = useRef(onBack)
  useEffect(() => { cb.current = onBack })
  useEffect(() => {
    if (!active || typeof window === 'undefined' || !window.history?.pushState) return
    installBack()
    const e: Entry = { cb, done: false }
    stack.push(e)
    depth++
    window.history.pushState({ fc: 'step' }, '')
    return () => {
      if (e.done) return
      e.done = true
      const i = stack.indexOf(e)
      if (i >= 0) stack.splice(i, 1)
      sync()
    }
  }, [active])
}
