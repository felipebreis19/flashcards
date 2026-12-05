export type ColorMode = 'system' | 'light' | 'dark'
export type CounterMode = 'numbers' | 'remaining'
export type GradeButtons = 2 | 4
export interface UiSettings {
  colorMode: ColorMode; counterMode: CounterMode; showProgressBar: boolean; gradeButtons: GradeButtons
  /** no verso, comentário e link da questão já abertos (senão, recolhidos até tocar) */
  alwaysShowComment: boolean; alwaysShowLink: boolean
}

const KEY = 'fc.settings'
const DEFAULTS: UiSettings = { colorMode: 'system', counterMode: 'numbers', showProgressBar: true, gradeButtons: 2, alwaysShowComment: false, alwaysShowLink: false }

export function loadSettings(): UiSettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULTS }
    const s = JSON.parse(raw) as Partial<UiSettings>
    return {
      colorMode: ['system', 'light', 'dark'].includes(s.colorMode as string) ? (s.colorMode as ColorMode) : DEFAULTS.colorMode,
      counterMode: s.counterMode === 'remaining' ? 'remaining' : 'numbers',
      showProgressBar: typeof s.showProgressBar === 'boolean' ? s.showProgressBar : true,
      gradeButtons: s.gradeButtons === 4 ? 4 : 2,
      alwaysShowComment: s.alwaysShowComment === true,
      alwaysShowLink: s.alwaysShowLink === true,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveSettings(s: UiSettings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* storage indisponível */ }
}

const BG = { light: '#F6F1E7', dark: '#17140F' }
let systemListener: (() => void) | null = null

export function applyColorMode(mode: ColorMode): void {
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
  const dark = mode === 'dark' || (mode === 'system' && !!mq?.matches)
  const root = document.documentElement
  root.dataset.mode = dark ? 'dark' : 'light'
  // barras do sistema (status em cima, navegação embaixo) e bordas da tela na cor do tema
  root.style.colorScheme = dark ? 'dark' : 'light'
  root.style.backgroundColor = dark ? BG.dark : BG.light
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.appendChild(meta) }
  meta.content = dark ? BG.dark : BG.light
  // no modo "sistema", acompanha quando o celular troca de claro para escuro
  if (systemListener) { mq?.removeEventListener?.('change', systemListener); systemListener = null }
  if (mode === 'system' && mq) { systemListener = () => applyColorMode('system'); mq.addEventListener?.('change', systemListener) }
}
