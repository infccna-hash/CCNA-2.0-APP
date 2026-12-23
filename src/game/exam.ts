import { districts } from '../content'
import type { Challenge, District, Lesson } from './types'
import { acceptsTyped, norm } from './cli'
import { cardOf } from './review'
import type { ExamRecord } from './store'
import { t } from '../i18n'

// The mock exam: questions drawn from every mission in the official domain weights, one clock,
// no feedback until the end. The running exam is saved on the device after every answer, so
// closing the app loses nothing, but the clock keeps running, as in the real exam room.

/** The real exam gives 120 minutes. Cisco does not publish the question count; 100 keeps the pace realistic. */
export const EXAM_MODES = [
  { id: 'full', name: t('Full exam'), questions: 100, minutes: 120 },
  { id: 'half', name: t('Half exam'), questions: 50, minutes: 60 },
  { id: 'quick', name: t('Quick check'), questions: 20, minutes: 24 },
] as const
export type ExamMode = (typeof EXAM_MODES)[number]
export type ExamModeId = ExamMode['id']
export const modeOf = (id: string): ExamMode => EXAM_MODES.find((m) => m.id === id) ?? EXAM_MODES[0]

/**
 * What the player answered. Options are stored by their index in the content, not on screen:
 * mcq / fill = option, order = items in the chosen order, match = the right side given to each
 * left side, terminal / sprint = the typed text. null = skipped.
 */
export type Answer = number | number[] | string | null

export interface ExamSession {
  v: 1
  mode: ExamModeId
  seed: number // fixes how options are shuffled, so a resumed exam looks the same
  keys: string[] // lessonId#index, see review.ts
  answers: Answer[] // one per question reached so far
  startedAt: number
  finishedAt?: number
}

// ---------- Drawing the questions ----------

/** Small seeded generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = a
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffled<T>(arr: readonly T[], rand: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Questions per domain, from the blueprint weights. Largest remainder, so they always add up to n. */
export function quotas(n: number): Record<string, number> {
  const w = districts.map((d) => ({ id: d.id, exact: (parseFloat(d.weight) / 100) * n }))
  const out = Object.fromEntries(w.map((x) => [x.id, Math.floor(x.exact)]))
  let left = n - Object.values(out).reduce((a, b) => a + b, 0)
  for (const x of [...w].sort((a, b) => (b.exact % 1) - (a.exact % 1))) if (left-- > 0) out[x.id]++
  return out
}

/** Pick n from one domain, one mission at a time so every topic gets a turn. Questions in `avoid` come last. */
function drawDomain(d: District, n: number, avoid: Set<string>, rand: () => number): string[] {
  const missions = shuffled(d.lessons, rand).map((l) =>
    shuffled(l.challenges.map((_, i) => `${l.id}#${i}`), rand),
  )
  const out: string[] = []
  for (const pool of [missions.map((m) => m.filter((k) => !avoid.has(k))), missions.map((m) => m.filter((k) => avoid.has(k)))])
    while (out.length < n && pool.some((m) => m.length))
      for (const m of pool) if (out.length < n && m.length) out.push(m.pop()!)
  return out
}

export function newExam(mode: ExamModeId, avoid: string[] = [], seed = Math.floor(Math.random() * 2 ** 32), now = Date.now()): ExamSession {
  const rand = rng(seed)
  const q = quotas(modeOf(mode).questions)
  const seen = new Set(avoid)
  const keys = shuffled(districts.flatMap((d) => drawDomain(d, q[d.id], seen, rand)), rand)
  return { v: 1, mode, seed, keys, answers: [], startedAt: now }
}

/** Display order for the options of question i: the same every time it is shown. */
export const optionOrder = (s: ExamSession, i: number, n: number, salt = 0) =>
  shuffled(Array.from({ length: n }, (_, k) => k), rng(s.seed + i * 1009 + salt * 7919))

// ---------- Clock ----------

export const deadline = (s: ExamSession) => s.startedAt + modeOf(s.mode).minutes * 60_000
export const msLeft = (s: ExamSession, now = Date.now()) => Math.max(0, deadline(s) - now)

/** H:MM:SS, or M:SS under an hour. */
export function clock(ms: number) {
  const sec = Math.ceil(ms / 1000)
  const h = Math.floor(sec / 3600)
  const mm = Math.floor((sec % 3600) / 60)
  const ss = String(sec % 60).padStart(2, '0')
  return h ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`
}

// ---------- Marking ----------

/** All or nothing, like the missions: one wrong pair or block out of place makes the question wrong. */
export function isRight(c: Challenge, a: Answer | undefined): boolean {
  if (a === null || a === undefined) return false
  switch (c.type) {
    case 'mcq':
    case 'fill':
      return a === c.answer
    case 'order':
      return Array.isArray(a) && a.length === c.items.length && a.every((v, i) => v === i)
    case 'match':
      return Array.isArray(a) && a.length === c.pairs.length && a.every((v, i) => v === i)
    case 'terminal':
      return typeof a === 'string' && acceptsTyped(c.device, c.accept, a)
    case 'sprint':
      return typeof a === 'string' && c.accept.some((x) => norm(x) === norm(a))
  }
}

/** The player's answer as text, for the review at the end. */
export function givenText(c: Challenge, a: Answer | undefined): string {
  if (a === undefined) return t('Not reached')
  if (a === null) return t('Skipped')
  switch (c.type) {
    case 'mcq':
    case 'fill':
      return c.options[a as number]
    case 'order':
      return (a as number[]).map((i) => c.items[i]).join(' → ')
    case 'match':
      return (a as number[]).map((r, l) => `${c.pairs[l][0]} = ${c.pairs[r][1]}`).join(', ')
    default:
      return a as string
  }
}

export interface Tally {
  right: number
  total: number
}

export interface Report {
  readiness: number // 0-100
  right: number
  total: number
  reached: number
  domains: (Tally & { d: District })[]
  weakest: (Tally & { lesson: Lesson; d: District })[] // missions with a miss, worst first
  missed: number[] // indexes of wrong, skipped and unreached questions
  verdict: Verdict
}

/**
 * The questions are drawn in the exam's own domain weights, so the plain percentage right is
 * already the weighted readiness score. Questions the clock cut off count as wrong.
 */
export function report(s: ExamSession): Report {
  const domains = districts.map((d) => ({ d, right: 0, total: 0 }))
  const missions = new Map<string, Report['weakest'][number]>()
  const missed: number[] = []
  s.keys.forEach((k, i) => {
    const q = cardOf(k)!
    const ok = isRight(q.c, s.answers[i])
    if (!ok) missed.push(i)
    const dom = domains.find((x) => x.d.id === q.districtId)!
    const m = missions.get(q.lesson.id) ?? { lesson: q.lesson, d: dom.d, right: 0, total: 0 }
    missions.set(q.lesson.id, m)
    for (const tally of [dom, m]) {
      tally.total++
      if (ok) tally.right++
    }
  })
  const total = s.keys.length
  const right = total - missed.length
  const readiness = Math.round((right / total) * 100)
  const weakest = [...missions.values()]
    .filter((m) => m.right < m.total)
    .sort((a, b) => b.total - b.right - (a.total - a.right) || a.right / a.total - b.right / b.total)
  return { readiness, right, total, reached: s.answers.length, domains, weakest, missed, verdict: judge(s.mode, readiness, domains) }
}

/** Our own cautious targets: Cisco does not publish the pass mark. */
export const READY = 85
export const DOMAIN_FLOOR = 70

export type Verdict = 'ready' | 'confirm' | 'gap' | 'close' | 'not-yet'

export function judge(mode: ExamModeId, readiness: number, domains: Tally[]): Verdict {
  if (readiness < DOMAIN_FLOOR) return 'not-yet'
  if (readiness < READY) return 'close'
  if (mode === 'quick') return 'confirm' // 20 questions are too few to call anyone ready
  return domains.some(belowFloor) ? 'gap' : 'ready'
}

export const pct = (x: Tally) => (x.total ? Math.round((x.right / x.total) * 100) : 0)
export const belowFloor = (x: Tally) => pct(x) < DOMAIN_FLOOR

export function toRecord(s: ExamSession, r: Report): ExamRecord {
  return {
    at: s.finishedAt!,
    mode: s.mode,
    right: r.right,
    total: r.total,
    domains: Object.fromEntries(r.domains.map((x) => [x.d.id, [x.right, x.total]])),
  }
}

/** Misses worth reviewing: questions the player saw. Ones the clock cut off were never tried. */
export const reviewKeys = (s: ExamSession, r: Report) => r.missed.filter((i) => i < s.answers.length).map((i) => s.keys[i])

// ---------- Saved on this device ----------
// One slot: the running exam, or the last finished one (for its report, and so the next exam avoids its questions).

const KEY = 'neon-grid-exam-v1'

export function loadExam(): ExamSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as ExamSession | null
    // An update may have removed a question; an exam that lost one cannot be marked fairly.
    if (s?.v === 1 && Array.isArray(s.keys) && s.keys.length && Array.isArray(s.answers) && s.keys.every((k) => cardOf(k))) return s
  } catch {
    /* storage blocked or corrupt */
  }
  return null
}

export function saveExam(s: ExamSession | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  } catch {
    /* ignore: the exam just will not survive a reload */
  }
}
