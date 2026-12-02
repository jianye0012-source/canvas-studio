export type Theme = 'dark' | 'light'

const KEY = 'comfyreel.theme'

export let theme: Theme = 'dark'

export function storedTheme(): Theme {
  try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}

/** Puts the theme on <html>, where tokens.css hangs the light palette off `[data-theme='light']`. */
export function applyTheme(next: Theme) {
  theme = next
  const root = document.documentElement
  if (next === 'light') root.dataset.theme = 'light'
  else delete root.dataset.theme
}

export function setTheme(next: Theme) {
  try { localStorage.setItem(KEY, next) } catch { }
  applyTheme(next)
}

export const initTheme = () => applyTheme(storedTheme())
