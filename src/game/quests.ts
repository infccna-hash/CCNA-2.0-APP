import { t } from '../i18n'
import { districts } from '../content'
import type { Save } from './store'
import { today } from './store'
import { dueCards } from './review'

// Daily quests: three goals a day, picked from the date so every device shows the same ones.
export interface Quest {
  id: string
  text: string
  kind: string // progress counter in save.daily.progress
  goal: number
  xp: number
  needs?: (s: Save) => boolean
}

const hasBossUnlocked = (s: Save) =>
  s.bossesDefeated.length > 0 || districts.some((d) => d.lessons.length > 0 && d.lessons.every((l) => s.completed[l.id]))

export const QUESTS: Quest[] = [
  { id: 'missions2', text: t('Clear 2 missions'), kind: 'missions', goal: 2, xp: 15 },
  { id: 'correct15', text: t('Get 15 answers right'), kind: 'correct', goal: 15, xp: 10 },
  { id: 'combo5', text: t('Hit a x5 combo'), kind: 'combo', goal: 5, xp: 10 },
  { id: 'perfect1', text: t('Finish a mission at 100%'), kind: 'perfect', goal: 1, xp: 15 },
  { id: 'practice1', text: t('Finish a practice run'), kind: 'practice', goal: 1, xp: 10, needs: (s) => Object.keys(s.completed).length > 0 },
  { id: 'arcade8', text: t('Score 8 in the Subnet Arcade'), kind: 'arcade', goal: 8, xp: 15, needs: (s) => !!s.completed['u4-subnet'] },
  { id: 'review8', text: t('Review 8 weak spots'), kind: 'review', goal: 8, xp: 15, needs: (s) => dueCards(s).length >= 8 },
  { id: 'lab1', text: t('Fix a network in the Labs'), kind: 'labs', goal: 1, xp: 20, needs: (s) => !!s.completed['u2-cables'] },
  { id: 'bosshits5', text: t('Land 5 boss hits'), kind: 'bossHits', goal: 5, xp: 15, needs: hasBossUnlocked },
]

function hash(s: string) {
  let h = 7
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

/** Today's three quests. Once picked for a day they stay fixed, even if more unlock later. */
export function todaysQuests(s: Save): Quest[] {
  if (s.daily.date === today() && s.daily.picks?.length) {
    return s.daily.picks.map((id) => QUESTS.find((q) => q.id === id)).filter((q): q is Quest => !!q)
  }
  return pickQuests(s)
}

export function pickQuests(s: Save): Quest[] {
  const pool = QUESTS.filter((q) => !q.needs || q.needs(s))
  const picked: Quest[] = []
  let h = hash(today())
  let guard = 0
  while (picked.length < 3 && picked.length < pool.length && guard++ < 64) {
    const q = pool[h % pool.length]
    if (!picked.includes(q)) picked.push(q)
    // 32-bit LCG step. Math.imul keeps the low bits; a plain multiply overflows doubles and gets stuck.
    h = (Math.imul(h, 1103515245) + 12345) >>> 0
  }
  // Never loop forever: top up in pool order if the guard ever trips.
  for (const q of pool) if (picked.length < Math.min(3, pool.length) && !picked.includes(q)) picked.push(q)
  return picked
}

export function progressOf(s: Save, q: Quest) {
  return s.daily.date === today() ? Math.min(q.goal, s.daily.progress[q.kind] ?? 0) : 0
}

export function isClaimed(s: Save, q: Quest) {
  return s.daily.date === today() && s.daily.claimed.includes(q.id)
}
