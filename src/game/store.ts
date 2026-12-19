import { useSyncExternalStore } from 'react'

// All progress is kept on the device (localStorage) for the prototype.
// Accounts and cloud saves come in step 3.

export const MAX_HEARTS = 5
export const HEART_REFILL_MS = 20 * 60 * 1000 // one heart every 20 minutes

export interface Save {
  callsign: string
  xp: number
  hearts: number
  heartsAt: number // time the heart count was last brought up to date
  streak: number
  lastPlayed: string | null // YYYY-MM-DD, local time
  completed: Record<string, { best: number; plays: number }>
  bossesDefeated: string[]
  seenIntro: boolean
}

const KEY = 'neon-grid-save-v1'

const fresh = (): Save => ({
  callsign: '',
  xp: 0,
  hearts: MAX_HEARTS,
  heartsAt: Date.now(),
  streak: 0,
  lastPlayed: null,
  completed: {},
  bossesDefeated: [],
  seenIntro: false,
})

function load(): Save {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...fresh(), ...JSON.parse(raw) }
  } catch {
    /* storage blocked or corrupt: start fresh */
  }
  return fresh()
}

let state: Save = refill(load())
const listeners = new Set<() => void>()

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* ignore: progress just will not survive a reload */
  }
}

function set(next: Save) {
  state = next
  persist()
  listeners.forEach((l) => l())
}

export function refill(s: Save, now = Date.now()): Save {
  if (s.hearts >= MAX_HEARTS) return { ...s, heartsAt: now }
  const gained = Math.floor((now - s.heartsAt) / HEART_REFILL_MS)
  if (gained <= 0) return s
  const hearts = Math.min(MAX_HEARTS, s.hearts + gained)
  return { ...s, hearts, heartsAt: hearts >= MAX_HEARTS ? now : s.heartsAt + gained * HEART_REFILL_MS }
}

export const today = (d = new Date()) => d.toLocaleDateString('en-CA') // YYYY-MM-DD

function yesterday() {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return today(d)
}

/** Streak as shown: it drops to 0 once a whole day was missed. */
export function liveStreak(s: Save) {
  return s.lastPlayed === today() || s.lastPlayed === yesterday() ? s.streak : 0
}

export function msToNextHeart(s: Save, now = Date.now()) {
  if (s.hearts >= MAX_HEARTS) return 0
  return Math.max(0, HEART_REFILL_MS - (now - s.heartsAt))
}

export const RANKS = [
  { name: 'Script Kid', xp: 0 },
  { name: 'Packet Pusher', xp: 150 },
  { name: 'Netrunner', xp: 400 },
  { name: 'Ghost', xp: 1000 },
  { name: 'Grid Architect', xp: 2500 },
]

export function rankFor(xp: number) {
  let i = 0
  RANKS.forEach((r, idx) => {
    if (xp >= r.xp) i = idx
  })
  return { ...RANKS[i], index: i, next: RANKS[i + 1] }
}

export const game = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  tick() {
    const next = refill(state)
    if (next !== state) set(next)
  },
  setCallsign(callsign: string) {
    set({ ...state, callsign, seenIntro: true })
  },
  loseHeart() {
    const s = refill(state)
    const hearts = Math.max(0, s.hearts - 1)
    set({ ...s, hearts, heartsAt: s.hearts >= MAX_HEARTS ? Date.now() : s.heartsAt })
  },
  gainHeart() {
    const s = refill(state)
    set({ ...s, hearts: Math.min(MAX_HEARTS, s.hearts + 1) })
  },
  /** Called when any lesson, practice run or boss fight ends with a win. */
  finish(opts: { lessonId?: string; bossId?: string; xp: number; accuracy: number }) {
    const s = refill(state)
    const t = today()
    const streak = s.lastPlayed === t ? s.streak : s.lastPlayed === yesterday() ? s.streak + 1 : 1
    const completed = { ...s.completed }
    if (opts.lessonId) {
      const prev = completed[opts.lessonId]
      completed[opts.lessonId] = {
        best: Math.max(prev?.best ?? 0, opts.accuracy),
        plays: (prev?.plays ?? 0) + 1,
      }
    }
    const bossesDefeated =
      opts.bossId && !s.bossesDefeated.includes(opts.bossId) ? [...s.bossesDefeated, opts.bossId] : s.bossesDefeated
    const before = { streak: liveStreak(s), rank: rankFor(s.xp) }
    set({ ...s, xp: s.xp + opts.xp, streak, lastPlayed: t, completed, bossesDefeated })
    return { streakBefore: before.streak, streak, rankUp: rankFor(s.xp + opts.xp).index > before.rank.index }
  },
  /** Replace the save, for example with a merged cloud save. */
  load(next: Save) {
    set(refill({ ...fresh(), ...next }))
  },
  reset() {
    set(fresh())
  },
}

export function useGame() {
  return useSyncExternalStore(game.subscribe, game.get)
}
