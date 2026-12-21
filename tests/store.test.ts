import './setup'
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { decodeSave, encodeSave, game, HEART_REFILL_MS, MAX_HEARTS, mergeSaves, msToNextHeart, refill, today, type Save } from '../src/game/store'
import { pickQuests } from '../src/game/quests'
import { matchesCommand } from '../src/game/cli'
import { nextQuestion } from '../src/game/subnet'

test('transfer codes round-trip and reject damage', () => {
  game.reset()
  const s = { ...game.get(), callsign: 'Ghost', xp: 420, streak: 4, labs: ['lab-dark-port'] }
  const back = decodeSave(encodeSave(s)) as Save
  assert.equal(back.xp, 420)
  assert.deepEqual(back.labs, ['lab-dark-port'])
  const code = encodeSave(s)
  assert.equal(typeof decodeSave(code.slice(0, -2) + 'zz'), 'string')
  assert.equal(typeof decodeSave('hello'), 'string')
})

test('merge never loses hearts, streak, labs or progress, either way round', () => {
  game.reset()
  const base = game.get()
  const local = { ...base, callsign: 'Local', xp: 100, hearts: 5, heartsAt: Date.now(), streak: 4, lastPlayed: today(), labs: ['a'] }
  const other = { ...base, callsign: 'Other', xp: 300, hearts: 0, heartsAt: Date.now(), streak: 0, lastPlayed: '2026-12-10', labs: ['b'], completed: { x: { best: 90, plays: 2 } } }
  for (const m of [mergeSaves(local, other), mergeSaves(other, local)]) {
    assert.equal(m.xp, 300)
    assert.equal(m.callsign, 'Other')
    assert.equal(m.hearts, 5)
    assert.equal(m.streak, 4)
    assert.deepEqual([...m.labs].sort(), ['a', 'b'])
    assert.equal(m.completed.x.best, 90)
  }
})

test('IOS prefix matching: keywords shorten, values must be exact', () => {
  const cases: [string, string, boolean][] = [
    ['sh ip int b', 'show ip interface brief', true],
    ['s ip int b', 'show ip interface brief', false],
    ['show ip int', 'show ip interface brief', false],
    ['conf t', 'configure terminal', true],
    ['ip ro 0.0.0.0 0.0.0.0 198.51.100.1 130', 'ip route 0.0.0.0 0.0.0.0 198.51.100.1 130', true],
    ['ip ro 0.0.0.0 0.0.0.0 198.51.100.1 13', 'ip route 0.0.0.0 0.0.0.0 198.51.100.1 130', false],
    ['ipv6 ro ::/0 2001:d', 'ipv6 route ::/0 2001:db8:0:12::2', false],
  ]
  for (const [typed, accepted, want] of cases) assert.equal(matchesCommand(typed, accepted), want, `${typed} vs ${accepted}`)
})

test('daily quests: a fresh save gets 3 different quests on every date for 3 years, without hanging', () => {
  game.reset()
  const fresh = { ...game.get(), callsign: 'New', seenIntro: true }
  const start = new Date(2026, 0, 1).getTime()
  mock.timers.enable({ apis: ['Date'], now: start })
  try {
    for (let d = 0; d < 365 * 3; d++) {
      mock.timers.setTime(start + d * 86_400_000 + 12 * 3_600_000)
      const qs = pickQuests(fresh)
      assert.equal(qs.length, 3)
      assert.equal(new Set(qs.map((q) => q.id)).size, 3)
    }
  } finally {
    mock.timers.reset()
  }
})

test('subnet arcade questions always carry an answer that is accepted', () => {
  for (let i = 0; i < 2000; i++) {
    const q = nextQuestion()
    assert.ok(q.prompt && q.answer, 'empty question')
    assert.ok(q.accept.includes(q.answer), `answer not accepted: ${q.prompt}`)
  }
})

test('hearts: 5 max, one heart every 20 minutes, no early or over refill', () => {
  // Literal numbers, not the exported constants alone: drifting to 10 minutes must fail here.
  assert.equal(MAX_HEARTS, 5)
  assert.equal(HEART_REFILL_MS, 20 * 60 * 1000)

  const base = { ...game.get(), hearts: 5, heartsAt: 1_000 }
  // At full hearts nothing refills, and the clock is re-anchored to now.
  assert.deepEqual(refill(base, 2_000), { ...base, heartsAt: 2_000 })

  const empty = { ...base, hearts: 0 }
  assert.equal(refill(empty, 1_000 + 19 * 60 * 1000 + 59_999).hearts, 0, '19:59 is not a heart')
  assert.equal(refill(empty, 1_000 + 20 * 60 * 1000).hearts, 1, 'one heart at 20:00')

  // A partial interval is kept, not rounded up: 30 minutes from empty is still one heart,
  // and the clock stays anchored to the heart that arrived.
  const part = refill(empty, 1_000 + 30 * 60 * 1000)
  assert.equal(part.hearts, 1)
  assert.equal(part.heartsAt, 1_000 + 20 * 60 * 1000)

  // Two full intervals from 3 hearts reaches the cap and re-anchors the clock.
  const capped = refill({ ...base, hearts: 3 }, 1_000 + 2 * HEART_REFILL_MS)
  assert.deepEqual(capped, { ...base, hearts: 5, heartsAt: 1_000 + 2 * HEART_REFILL_MS })

  // msToNextHeart: 0 at full, the remaining slice otherwise.
  assert.equal(msToNextHeart(base, 5_000), 0)
  assert.equal(msToNextHeart({ ...base, hearts: 4 }, 1_000 + 5 * 60 * 1000), 15 * 60 * 1000)
})
