import './setup'
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { decodeSave, encodeSave, game, mergeSaves, today, type Save } from '../src/game/store'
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
