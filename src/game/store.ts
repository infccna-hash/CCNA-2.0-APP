import { t } from '../i18n'
import { useSyncExternalStore } from 'react'

// All progress is kept on the device (localStorage) for the prototype.
// To move between devices, players copy a transfer code (see encodeSave / decodeSave).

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
  muted: boolean // sound only; vibration follows the device's reduce-motion setting
  arcadeBest: number
  cableBest: number // Cable Match: most pairs in one run
  runBest: number // Cable Run: most links cabled right in one run
  drillBest: Record<string, number> // speed drills: most pairs in one run, by deck id
  daily: Daily
  labs: string[] // troubleshooting labs cleared
  review: Record<string, Card> // weak spots: missed questions, keyed lessonId#index
  builds: string[] // free-build sandbox goals cleared
  exams: ExamRecord[] // finished mock exams, oldest first
  incidents: Record<string, number> // blackout runs won: best time in seconds
  designs: Record<string, DesignBest> // design missions won
}

export interface DesignBest {
  stars: number // 1-3, most in one win
  cost: number // cheapest design that held, in credits
}

/** One finished mock exam. Kept small, because it travels in transfer codes. */
export interface ExamRecord {
  at: number // finish time, ms
  mode: string
  right: number
  total: number
  domains: Record<string, [right: number, total: number]> // by district id
}

export const MAX_EXAMS = 20 // older ones are dropped

/** A missed question in the review deck (Leitner box + next due date). */
export interface Card {
  box: number // 0 = just missed; each correct review moves it up one box
  due: string // YYYY-MM-DD, local time
  misses: number
}

/** Days until the next review after a correct answer, per box reached. Past the last box the card graduates. */
export const REVIEW_DAYS = [1, 3, 7, 16, 35]

export function addDays(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number)
  return today(new Date(y, m - 1, d + n))
}

export interface Daily {
  date: string // YYYY-MM-DD, local time
  progress: Record<string, number>
  claimed: string[]
  picks?: string[] // quest ids chosen for this date
}

const KEY = 'neon-grid-save-v1'

export const fresh = (): Save => ({
  callsign: '',
  xp: 0,
  hearts: MAX_HEARTS,
  heartsAt: Date.now(),
  streak: 0,
  lastPlayed: null,
  completed: {},
  bossesDefeated: [],
  seenIntro: false,
  muted: false,
  arcadeBest: 0,
  cableBest: 0,
  runBest: 0,
  drillBest: {},
  daily: { date: '', progress: {}, claimed: [] },
  labs: [],
  review: {},
  builds: [],
  exams: [],
  incidents: {},
  designs: {},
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
  { name: t('Script Kid'), xp: 0 },
  { name: t('Packet Pusher'), xp: 150 },
  { name: t('Netrunner'), xp: 400 },
  { name: t('Ghost'), xp: 1000 },
  { name: t('Grid Architect'), xp: 2500 },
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
  /** Replace the save, for example with one merged from a transfer code. */
  load(next: Save) {
    set(refill({ ...fresh(), ...next }))
  },
  toggleMute() {
    set({ ...state, muted: !state.muted })
  },
  /** Count progress toward today's quests. kind is a quest metric such as 'correct' or 'missions'. */
  track(kind: string, amount = 1, mode: 'add' | 'max' = 'add') {
    const t = today()
    const d = state.daily.date === t ? state.daily : { date: t, progress: {}, claimed: [] }
    const cur = d.progress[kind] ?? 0
    const next = mode === 'max' ? Math.max(cur, amount) : cur + amount
    if (next === cur && d === state.daily) return
    set({ ...state, daily: { ...d, progress: { ...d.progress, [kind]: next } } })
  },
  setDailyPicks(ids: string[]) {
    const t = today()
    const d = state.daily.date === t ? state.daily : { date: t, progress: {}, claimed: [] }
    if (d.picks?.length) return
    set({ ...state, daily: { ...d, picks: ids } })
  },
  claimQuest(id: string, xp: number) {
    const t = today()
    if (state.daily.date !== t || state.daily.claimed.includes(id)) return false
    set({ ...state, xp: state.xp + xp, daily: { ...state.daily, claimed: [...state.daily.claimed, id] } })
    return true
  },
  /** A question was missed in a mission or boss fight: it goes (back) to the bottom box, due today. */
  markMiss(key: string) {
    const prev = state.review[key]
    set({ ...state, review: { ...state.review, [key]: { box: 0, due: today(), misses: (prev?.misses ?? 0) + 1 } } })
  },
  /** Answer a card in the review deck. Right: up a box, due later (or graduates). Wrong: back to box 0, due tomorrow. */
  reviewAnswer(key: string, ok: boolean) {
    const prev = state.review[key]
    if (!prev) return
    const review = { ...state.review }
    if (ok) {
      const box = prev.box + 1
      if (box > REVIEW_DAYS.length) delete review[key]
      else review[key] = { ...prev, box, due: addDays(today(), REVIEW_DAYS[box - 1]) }
    } else {
      review[key] = { box: 0, due: addDays(today(), 1), misses: prev.misses + 1 }
    }
    set({ ...state, review })
  },
  /** A sandbox build goal was met. Returns true the first time only (the XP is then given by finish). */
  clearBuild(id: string) {
    if (state.builds.includes(id)) return false
    set({ ...state, builds: [...state.builds, id] })
    return true
  },
  clearLab(id: string) {
    if (!state.labs.includes(id)) set({ ...state, labs: [...state.labs, id] })
  },
  /** A mock exam ended: keep the score, and put the misses in the review deck. */
  recordExam(rec: ExamRecord, missed: string[]) {
    const review = { ...state.review }
    for (const k of missed) review[k] = { box: 0, due: today(), misses: (review[k]?.misses ?? 0) + 1 }
    set({ ...state, review, exams: mergeExams(state.exams, [rec]) })
  },
  /** A blackout run was won. Keeps the fastest time; returns true on the first win. */
  clearIncident(id: string, seconds: number) {
    const prev = state.incidents[id]
    if (prev === undefined || seconds < prev) set({ ...state, incidents: { ...state.incidents, [id]: seconds } })
    return prev === undefined
  },
  /** A design held. Keeps the most stars and the lowest cost; returns true on the first win. */
  clearDesign(id: string, won: DesignBest) {
    const prev = state.designs[id]
    set({ ...state, designs: mergeDesigns(state.designs, { [id]: won }) })
    return prev === undefined
  },
  setArcadeBest(score: number) {
    if (score > state.arcadeBest) set({ ...state, arcadeBest: score })
  },
  setCableBest(score: number) {
    if (score > state.cableBest) set({ ...state, cableBest: score })
  },
  setRunBest(score: number) {
    if (score > state.runBest) set({ ...state, runBest: score })
  },
  setDrillBest(id: string, score: number) {
    if (score > (state.drillBest[id] ?? 0)) set({ ...state, drillBest: { ...state.drillBest, [id]: score } })
  },
  reset() {
    set(fresh())
  },
}

export function useGame() {
  return useSyncExternalStore(game.subscribe, game.get)
}

// ---------- Transfer codes ----------
// A code is "NG1-" + base64 of the save JSON + "-" + a short checksum, so typos are caught.

function checksum(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

export function encodeSave(s: Save) {
  const json = JSON.stringify({ ...s, heartsAt: undefined })
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)))
  return `NG1-${b64}-${checksum(b64)}`
}

export function decodeSave(code: string): Save | string {
  const m = code.replace(/\s+/g, '').match(/^NG1-([A-Za-z0-9+/=]+)-([a-z0-9]+)$/)
  if (!m) return t('That does not look like a Neon Grid code. It should start with NG1-.')
  if (checksum(m[1]) !== m[2]) return t('The code is damaged. Copy the whole thing and try again.')
  try {
    const bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))
    const s = JSON.parse(new TextDecoder().decode(bytes))
    if (typeof s.xp !== 'number' || typeof s.completed !== 'object' || !Array.isArray(s.bossesDefeated)) throw 0
    return { ...fresh(), ...s, heartsAt: Date.now() }
  } catch {
    return t('The code could not be read.')
  }
}

/** Combine two saves without losing progress from either. */
export function mergeSaves(a: Save, b: Save): Save {
  const top = b.xp > a.xp ? b : a // callsign and XP come from the further-along save
  // Hearts and streak are judged on their own, so a code can never cost you either.
  const ra = refill(a)
  const rb = refill(b)
  const streakSrc = liveStreak(rb) > liveStreak(ra) ? rb : ra
  const heartsSrc = rb.hearts !== ra.hearts ? (rb.hearts > ra.hearts ? rb : ra) : rb.heartsAt < ra.heartsAt ? rb : ra
  const completed = { ...a.completed }
  for (const [id, v] of Object.entries(b.completed)) {
    const o = completed[id]
    completed[id] = o ? { best: Math.max(o.best, v.best), plays: Math.max(o.plays, v.plays) } : v
  }
  return {
    ...top,
    completed,
    bossesDefeated: [...new Set([...a.bossesDefeated, ...b.bossesDefeated])],
    seenIntro: true,
    muted: a.muted, // the device you are on keeps its own sound setting
    arcadeBest: Math.max(a.arcadeBest ?? 0, b.arcadeBest ?? 0),
    cableBest: Math.max(a.cableBest ?? 0, b.cableBest ?? 0),
    runBest: Math.max(a.runBest ?? 0, b.runBest ?? 0),
    drillBest: mergeBest(a.drillBest ?? {}, b.drillBest ?? {}),
    labs: [...new Set([...(a.labs ?? []), ...(b.labs ?? [])])],
    builds: [...new Set([...(a.builds ?? []), ...(b.builds ?? [])])],
    exams: mergeExams(a.exams ?? [], b.exams ?? []),
    incidents: mergeTimes(a.incidents ?? {}, b.incidents ?? {}),
    designs: mergeDesigns(a.designs ?? {}, b.designs ?? {}),
    review: mergeReview(a.review ?? {}, b.review ?? {}),
    daily: (b.daily?.date ?? '') > (a.daily?.date ?? '') ? b.daily : a.daily,
    streak: streakSrc.streak,
    lastPlayed: streakSrc.lastPlayed,
    hearts: heartsSrc.hearts,
    heartsAt: heartsSrc.heartsAt,
  }
}

/** Exams from both lists, one per finish time, oldest first, the newest MAX_EXAMS kept. */
function mergeExams(a: ExamRecord[], b: ExamRecord[]) {
  const byTime = new Map([...a, ...b].map((e) => [e.at, e]))
  return [...byTime.values()].sort((x, y) => x.at - y.at).slice(-MAX_EXAMS)
}

function mergeBest(a: Record<string, number>, b: Record<string, number>) {
  const out = { ...a }
  for (const [id, n] of Object.entries(b)) out[id] = Math.max(out[id] ?? 0, n)
  return out
}

/** Best times from both saves: the faster one wins. */
function mergeTimes(a: Record<string, number>, b: Record<string, number>) {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = Math.min(out[k] ?? v, v)
  return out
}

/** Design missions from both: the most stars and the lowest cost, each on its own. */
function mergeDesigns(a: Record<string, DesignBest>, b: Record<string, DesignBest>) {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) {
    const o = out[k]
    out[k] = o ? { stars: Math.max(o.stars, v.stars), cost: Math.min(o.cost, v.cost) } : v
  }
  return out
}

/** Weak spots from both saves. A card on both keeps the weaker box, the earlier due date and the higher miss count. */
function mergeReview(a: Record<string, Card>, b: Record<string, Card>) {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) {
    const o = out[k]
    out[k] = o ? { box: Math.min(o.box, v.box), due: o.due < v.due ? o.due : v.due, misses: Math.max(o.misses, v.misses) } : v
  }
  return out
}
