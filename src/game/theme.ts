import { useSyncExternalStore } from 'react'

// Dark is the game's own look, so it is the default. The choice belongs to the
// device, like the layout of Free Build: it is not part of the save or of transfer codes.
// index.html applies the stored theme before the first paint; keep KEY in step with it.

export type Theme = 'dark' | 'light'

const KEY = 'neon-grid-theme'
const BAR: Record<Theme, string> = { dark: '#07020f', light: '#f4effe' } // browser toolbar, same as --color-void

function load(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

let current = load()
const listeners = new Set<() => void>()

function apply() {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = current
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[current])
}
apply()

export const theme = {
  get: () => current,
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  toggle() {
    current = current === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(KEY, current)
    } catch {
      /* ignore: the choice just will not survive a reload */
    }
    apply()
    listeners.forEach((l) => l())
  },
}

export function useTheme() {
  return useSyncExternalStore(theme.subscribe, theme.get)
}

/** A see-through version of any colour, theme variables included (`${color}55` only works on hex). */
export const fade = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`

/** Text and line colour at a given strength: white on dark, ink on light. */
export const ink = (percent = 100) => fade('var(--color-white)', percent)
