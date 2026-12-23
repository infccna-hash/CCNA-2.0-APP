import './setup'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allLessons, districts } from '../src/content'
import type { Challenge } from '../src/game/types'
import { isIos } from '../src/game/cli'
import { cardOf } from '../src/game/review'
import { MAX_EXAMS, type Save, decodeSave, encodeSave, game, mergeSaves, today } from '../src/game/store'
import {
  type Answer,
  EXAM_MODES,
  type ExamSession,
  clock,
  deadline,
  givenText,
  isRight,
  judge,
  loadExam,
  msLeft,
  newExam,
  optionOrder,
  quotas,
  report,
  reviewKeys,
  saveExam,
  toRecord,
} from '../src/game/exam'

/** The right answer to a question, in the form the exam stores it. */
function solve(c: Challenge): Answer {
  if (c.type === 'mcq' || c.type === 'fill') return c.answer
  if (c.type === 'order') return c.items.map((_, i) => i)
  if (c.type === 'match') return c.pairs.map((_, i) => i)
  return c.accept[0]
}
const domainOf = (k: string) => cardOf(k)!.districtId
const count = (s: ExamSession, id: string) => s.keys.filter((k) => domainOf(k) === id).length
/** An exam where the first `wrong[domain]` questions of each domain are skipped and the rest are right. */
function sit(mode: 'full' | 'half' | 'quick', wrong: Record<string, number> = {}): ExamSession {
  const left = { ...wrong }
  const s = newExam(mode, [], 7, 1_000_000)
  s.answers = s.keys.map((k) => (left[domainOf(k)] > 0 ? (left[domainOf(k)]--, null) : solve(cardOf(k)!.c)))
  s.finishedAt = s.startedAt + 60_000
  return s
}

test('the full exam is 120 minutes in the v2.0 blueprint weights', () => {
  // Literal numbers from the official exam topics PDF, so an edit to a district's weight fails here.
  assert.deepEqual(quotas(100), { undercity: 25, market: 25, highway: 20, citadel: 20, aicore: 10 })
  assert.deepEqual(quotas(20), { undercity: 5, market: 5, highway: 4, citadel: 4, aicore: 2 })
  const half = quotas(50)
  assert.equal(Object.values(half).reduce((a, b) => a + b), 50)
  assert.equal(half.highway, 10)
  const s = newExam('full', [], 1, 0)
  assert.equal(deadline(s), 120 * 60_000)
})

test('every draw has the right size and mix, with no repeats', () => {
  for (const m of EXAM_MODES)
    for (let seed = 0; seed < 50; seed++) {
      const s = newExam(m.id, [], seed)
      assert.equal(s.keys.length, m.questions)
      assert.equal(new Set(s.keys).size, m.questions)
      const q = quotas(m.questions)
      for (const d of districts) assert.equal(count(s, d.id), q[d.id])
    }
})

test('a full exam touches every mission', () => {
  for (let seed = 0; seed < 50; seed++) {
    const hit = new Set(newExam('full', [], seed).keys.map((k) => cardOf(k)!.lesson.id))
    assert.equal(hit.size, allLessons.length)
  }
})

test('the next exam avoids the last one while there are fresh questions', () => {
  const a = newExam('full', [], 3)
  const b = newExam('full', a.keys, 4)
  const used = new Set(a.keys)
  assert.equal(b.keys.filter((k) => used.has(k)).length, 0)
  // Avoiding everything still gives a complete exam.
  const all = allLessons.flatMap((l) => l.challenges.map((_, i) => `${l.id}#${i}`))
  assert.equal(new Set(newExam('full', all, 5).keys).size, 100)
})

test('option order is a permutation and does not change on resume', () => {
  const s = newExam('quick', [], 9)
  for (let i = 0; i < 20; i++) {
    const o = optionOrder(s, i, 4)
    assert.deepEqual([...o].sort(), [0, 1, 2, 3])
    assert.deepEqual(optionOrder(JSON.parse(JSON.stringify(s)), i, 4), o)
  }
})

test('marking: the right answer passes and a skip fails, for every question in the game', () => {
  for (const l of allLessons)
    for (const c of l.challenges) {
      assert.ok(isRight(c, solve(c)), `${l.id}: ${c.prompt}`)
      assert.ok(!isRight(c, null))
      assert.ok(!isRight(c, undefined))
      assert.ok(givenText(c, solve(c)))
      if (c.type === 'mcq' || c.type === 'fill') assert.ok(!isRight(c, (c.answer + 1) % c.options.length))
      if (c.type === 'order' || c.type === 'match') {
        const a = solve(c) as number[]
        assert.ok(!isRight(c, [a[1], a[0], ...a.slice(2)]), `two swapped, ${l.id}: ${c.prompt}`)
        assert.ok(!isRight(c, a.slice(1)))
      }
      if (c.type === 'terminal' || c.type === 'sprint') assert.ok(!isRight(c, 'nope'))
    }
})

test('marking: IOS commands may be shortened, PC shells may not', () => {
  const c = { type: 'terminal', prompt: '', explain: '', accept: ['show ip route'] } as const
  assert.ok(isRight({ ...c, accept: [...c.accept], device: 'Router#' }, 'sh ip ro'))
  assert.ok(!isRight({ ...c, accept: [...c.accept], device: 'C:\\>' }, 'sh ip ro'))
  for (const d of ['Router#', 'Switch(config-if-range)#', 'R1>', 'R1(config)#', 'SW1(config-if)#']) assert.ok(isIos(d), d)
  for (const d of ['C:\\>', 'runner@linux:~$']) assert.ok(!isIos(d), d)
  // Every console prompt used in the missions is one or the other.
  for (const l of allLessons)
    for (const x of l.challenges)
      if (x.type === 'terminal') assert.equal(isIos(x.device), !/^[A-Z]:|@|\$/.test(x.device), `${l.id}: ${x.device}`)
})

test('clock: runs by wall time, stops at zero, reads H:MM:SS', () => {
  const s = newExam('quick', [], 1, 1000)
  assert.equal(msLeft(s, 1000), 24 * 60_000)
  assert.equal(msLeft(s, 1000 + 25 * 60_000), 0)
  assert.equal(clock(120 * 60_000), '2:00:00')
  assert.equal(clock(65_000), '1:05')
  assert.equal(clock(0), '0:00')
})

test('report: domain scores, weakest topics first, unreached questions count as wrong', () => {
  const s = sit('full', { highway: 8, aicore: 1 })
  const r = report(s)
  assert.equal(r.right, 91)
  assert.equal(r.readiness, 91)
  assert.deepEqual(r.domains.map((x) => [x.right, x.total]), [[25, 25], [25, 25], [12, 20], [20, 20], [9, 10]])
  assert.equal(r.verdict, 'gap', '91% overall, but routing is at 60%')
  const misses = r.weakest.map((m) => m.total - m.right)
  assert.deepEqual(misses, [...misses].sort((a, b) => b - a))
  assert.equal(misses.reduce((a, b) => a + b), 9)

  const cut = { ...s, answers: s.keys.slice(0, 10).map((k) => solve(cardOf(k)!.c)) }
  const rc = report(cut)
  assert.equal(rc.readiness, 10)
  assert.equal(rc.reached, 10)
  assert.equal(rc.missed.length, 90)
  assert.deepEqual(reviewKeys(cut, rc), [], 'questions never seen do not flood Weak spots')
})

test('verdict thresholds', () => {
  const ok = [{ right: 7, total: 10 }]
  const weak = [{ right: 69, total: 100 }]
  assert.equal(judge('full', 85, ok), 'ready')
  assert.equal(judge('half', 85, ok), 'ready')
  assert.equal(judge('quick', 100, ok), 'confirm')
  assert.equal(judge('full', 85, weak), 'gap')
  assert.equal(judge('full', 84, ok), 'close')
  assert.equal(judge('full', 70, ok), 'close')
  assert.equal(judge('full', 69, ok), 'not-yet')
})

test('recording: misses go to Weak spots due today, history keeps the newest', () => {
  game.reset()
  const s = sit('quick', { market: 2 })
  const r = report(s)
  const missed = reviewKeys(s, r)
  assert.equal(missed.length, 2)
  game.recordExam(toRecord(s, r), missed)
  for (const k of missed) assert.deepEqual(game.get().review[k], { box: 0, due: today(), misses: 1 })
  assert.deepEqual(game.get().exams[0].domains.market, [3, 5])
  for (let i = 1; i <= MAX_EXAMS + 3; i++) game.recordExam({ ...toRecord(s, r), at: s.finishedAt! + i }, [])
  assert.equal(game.get().exams.length, MAX_EXAMS)
  assert.equal(game.get().exams.at(-1)!.at, s.finishedAt! + MAX_EXAMS + 3)
})

test('exam history travels in transfer codes and merges without duplicates', () => {
  const s = game.get()
  const e = (at: number) => ({ at, mode: 'quick', right: 1, total: 20, domains: {} })
  const a = { ...s, exams: [e(1), e(3)] }
  const b = decodeSave(encodeSave({ ...s, exams: [e(2), e(3)] })) as Save
  assert.deepEqual(mergeSaves(a, b).exams.map((x) => x.at), [1, 2, 3])
  const old = { ...s } as Partial<Save>
  delete old.exams
  assert.deepEqual(mergeSaves(old as Save, b).exams.length, 2, 'saves from before the exam still merge')
})

test('a running exam survives a reload; one with a removed question is dropped', () => {
  const s = newExam('quick', [], 2)
  s.answers = [null, 1]
  saveExam(s)
  assert.deepEqual(loadExam(), s)
  saveExam({ ...s, keys: ['gone#0', ...s.keys.slice(1)] })
  assert.equal(loadExam(), null)
  saveExam(null)
  assert.equal(loadExam(), null)
})

test('questions make sense out of order', () => {
  // Exams, boss fights and reviews shuffle questions, so none may lean on the one before it.
  for (const l of allLessons)
    for (const c of l.challenges) assert.doesNotMatch(c.prompt, /^(Same|Still|Now|Then|Next)\b/, `${l.id}: ${c.prompt}`)
})
