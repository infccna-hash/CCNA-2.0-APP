import { allLessons, districts } from '../content'
import type { Challenge, Lesson } from './types'
import { type Save, today } from './store'

// The review deck: every missed question gets a stable key (lessonId#index), so the save
// stores only keys and the questions themselves stay in the content files.

const byChallenge = new WeakMap<Challenge, string>()
const byKey = new Map<string, { c: Challenge; lesson: Lesson; districtId: string }>()
for (const d of districts)
  for (const lesson of d.lessons)
    lesson.challenges.forEach((c, i) => {
      const key = `${lesson.id}#${i}`
      byChallenge.set(c, key)
      byKey.set(key, { c, lesson, districtId: d.id })
    })

export const keyOf = (c: Challenge) => byChallenge.get(c)
export const cardOf = (key: string) => byKey.get(key)

/** Cards due today or earlier, most overdue (then most missed) first. Unknown keys from old content are skipped. */
export function dueCards(s: Save, day = today()) {
  return Object.entries(s.review)
    .filter(([k, v]) => v.due <= day && byKey.has(k))
    .sort(([, a], [, b]) => (a.due === b.due ? b.misses - a.misses : a.due < b.due ? -1 : 1))
    .map(([k]) => k)
}

/** Missions with the most missed questions still in the deck. */
export function weakestMissions(s: Save, n = 3) {
  const count = new Map<string, number>()
  for (const [k, v] of Object.entries(s.review)) {
    const hit = byKey.get(k)
    if (hit) count.set(hit.lesson.id, (count.get(hit.lesson.id) ?? 0) + v.misses)
  }
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id, misses]) => ({ lesson: allLessons.find((l) => l.id === id)!, misses }))
}

export const deckSize = (s: Save) => Object.keys(s.review).filter((k) => byKey.has(k)).length
