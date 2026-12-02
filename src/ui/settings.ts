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

export function applyColorMode(mode: ColorMode): void {
  const dark = mode === 'dark' || (mode === 'system' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.mode = dark ? 'dark' : 'light'
}
