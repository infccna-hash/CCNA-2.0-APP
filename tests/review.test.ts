import './setup'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allLessons } from '../src/content'
import { REVIEW_DAYS, addDays, game, mergeSaves, today, type Save } from '../src/game/store'
import { cardOf, deckSize, dueCards, keyOf, weakestMissions } from '../src/game/review'

const keyAt = (l: number, c: number) => keyOf(allLessons[l].challenges[c])!

test('addDays handles month, year and leap-day rollover', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2027-02-28', 1), '2027-03-01')
  assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  assert.equal(addDays('2026-03-28', 3), '2026-03-31')
  assert.equal(addDays('2027-01-01', 35), '2027-02-05')
})

test('every challenge has a unique key that maps back to it', () => {
  const keys = new Set<string>()
  let n = 0
  for (const l of allLessons)
    for (const c of l.challenges) {
      const k = keyOf(c)
      assert.ok(k, `no key for a challenge in ${l.id}`)
      assert.equal(cardOf(k)!.c, c)
      keys.add(k)
      n++
    }
  assert.equal(keys.size, n)
})

test('a miss puts the card in box 0, due today, and counts the miss', () => {
  game.reset()
  const k = keyAt(3, 2)
  game.markMiss(k)
  game.markMiss(k)
  assert.deepEqual(game.get().review[k], { box: 0, due: today(), misses: 2 })
  assert.ok(dueCards(game.get()).includes(k))
})

test('each correct review climbs one box on the 1/3/7/16/35 schedule, then graduates', () => {
  game.reset()
  const k = keyAt(0, 1)
  game.markMiss(k)
  // The literal schedule, not the module's constant: a regression test has to fail when REVIEW_DAYS drifts.
  const SCHEDULE = [1, 3, 7, 16, 35]
  assert.deepEqual(REVIEW_DAYS, SCHEDULE)
  SCHEDULE.forEach((days, i) => {
    game.reviewAnswer(k, true)
    assert.deepEqual(game.get().review[k], { box: i + 1, due: addDays(today(), days), misses: 1 })
    assert.ok(!dueCards(game.get()).includes(k), 'not due again the same day')
  })
  game.reviewAnswer(k, true)
  assert.equal(game.get().review[k], undefined, 'graduated out of the deck')
})

test('a wrong review sends the card back to box 0, due tomorrow', () => {
  game.reset()
  const k = keyAt(1, 0)
  game.markMiss(k)
  game.reviewAnswer(k, true)
  game.reviewAnswer(k, true)
  game.reviewAnswer(k, false)
  assert.deepEqual(game.get().review[k], { box: 0, due: addDays(today(), 1), misses: 2 })
})

test('reviewing a key that is not in the deck changes nothing', () => {
  game.reset()
  const before = game.get()
  game.reviewAnswer(keyAt(0, 0), true)
  assert.equal(game.get(), before)
})

test('due cards: most overdue first, then most missed; unknown keys ignored', () => {
  const k1 = keyAt(0, 0)
  const k2 = keyAt(0, 1)
  const k3 = keyAt(0, 2)
  const s = {
    ...game.get(),
    review: {
      [k1]: { box: 1, due: '2026-01-05', misses: 1 },
      [k2]: { box: 0, due: '2026-01-01', misses: 1 },
      [k3]: { box: 0, due: '2026-01-05', misses: 4 },
      'gone#99': { box: 0, due: '2020-01-01', misses: 9 },
      [keyAt(0, 3)]: { box: 2, due: '2099-01-01', misses: 1 },
    },
  } as Save
  assert.deepEqual(dueCards(s, '2026-01-10'), [k2, k3, k1])
  assert.equal(deckSize(s), 4)
  assert.equal(weakestMissions(s, 1)[0].lesson.id, allLessons[0].id)
})

test('merging keeps the weaker box, the earlier due date and the higher miss count', () => {
  const s = game.get()
  const a = { ...s, review: { x: { box: 3, due: '2027-01-10', misses: 1 }, only_a: { box: 1, due: '2027-01-01', misses: 1 } } } as Save
  const b = { ...s, review: { x: { box: 1, due: '2027-01-20', misses: 4 }, only_b: { box: 2, due: '2027-02-01', misses: 1 } } } as Save
  const m = mergeSaves(a, b).review
  assert.deepEqual(m.x, { box: 1, due: '2027-01-10', misses: 4 })
  assert.ok(m.only_a && m.only_b)
  assert.deepEqual(mergeSaves(b, a).review, m, 'merge is symmetric')
})

test('saves from before the review deck merge and load without crashing', () => {
  const s = game.get()
  const old = { ...s } as Partial<Save>
  delete old.review
  const m = mergeSaves(old as Save, { ...s, review: { x: { box: 0, due: '2027-01-01', misses: 1 } } } as Save)
  assert.ok(m.review.x)
  game.load(old as Save)
  assert.deepEqual(game.get().review, {})
})
