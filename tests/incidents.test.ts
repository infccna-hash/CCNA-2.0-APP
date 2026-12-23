import './setup'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allLessons, districts } from '../src/content'
import { incidents } from '../src/content/incidents'
import { type Fault, allPass, applyCfg, breakNet, clock, drawFaults, healthy, incidentXp, liveFaults, passes } from '../src/game/incident'
import { decodeSave, encodeSave, fresh, game, mergeSaves, type Save } from '../src/game/store'

// Blackout runs: several faults at once on the Free Build network.

function subsets(pool: Fault[], n: number): Fault[][] {
  if (n === 0) return [[]]
  return pool.flatMap((f, i) => subsets(pool.slice(i + 1), n - 1).map((s) => [f, ...s]))
}
const get = (id: string) => incidents.find((i) => i.id === id)!
const pick = (id: string, ...ids: string[]) => ids.map((f) => get(id).faults.find((x) => x.id === f)!)

for (const inc of incidents) {
  test(`${inc.id}: works when healthy, and every single fault breaks something`, () => {
    assert.ok(allLessons.some((l) => l.id === inc.requires))
    assert.ok(districts.some((d) => d.id === inc.district))
    assert.ok(inc.faults.length > inc.draw, 'replays can differ')
    assert.equal(new Set(inc.faults.map((f) => f.id)).size, inc.faults.length)
    for (const c of inc.checks) assert.ok(passes(healthy(inc), c), `healthy: ${c.label}`)
    for (const f of inc.faults) assert.equal(allPass(inc, breakNet(inc, [f])), false, `${f.id} breaks nothing`)
  })

  test(`${inc.id}: every possible draw needs every repair, in any order`, () => {
    for (const set of subsets(inc.faults, inc.draw)) {
      const name = set.map((f) => f.id).join('+')
      const sb = breakNet(inc, set)
      assert.deepEqual(liveFaults(inc, sb, set), set, `${name}: all live at the start`)
      for (const order of [set, [...set].reverse()]) {
        let cur = sb
        order.forEach((f, i) => {
          assert.equal(allPass(inc, cur), false, `${name}: solved before repair ${i + 1}`)
          cur = applyCfg(cur, f.fix)
        })
        assert.ok(allPass(inc, cur), `${name}: not solved by its repairs`)
      }
    }
  })
}

test('a different but valid repair counts, and collateral damage is reported', () => {
  const inc = get('inc-static')
  const set = pick('inc-static', 'missing', 'shut', 'gw')
  let sb = breakNet(inc, set)
  // A default route instead of the missing static.
  sb = applyCfg(sb, [['R1', 'ip route 0.0.0.0 0.0.0.0 10.0.12.2']])
  assert.deepEqual(liveFaults(inc, sb, set)!.map((f) => f.id), ['shut', 'gw'])
  // Breaking something that worked: no honest list of what is left.
  assert.equal(liveFaults(inc, applyCfg(sb, [['R3', 'interface g0/1', 'shutdown']]), set), null)
})

test('shortcuts that ignore the design do not pass', () => {
  const market = get('inc-market')
  const flat = applyCfg(
    healthy(market),
    ['SW1', 'SW2'].map((s) => [s, 'interface fa0/2', 'switchport access vlan 10'] as [string, ...string[]]),
  )
  assert.equal(allPass(market, flat), false)
  const ospf = get('inc-ospf')
  assert.equal(allPass(ospf, applyCfg(healthy(ospf), [['R1', 'ip route 10.4.4.0 255.255.255.0 10.0.12.2']])), false)
})

test('drawing faults: the right number, no repeats, and every fault comes up', () => {
  for (const inc of incidents) {
    const seen = new Set<string>()
    for (let i = 0; i < 400; i++) {
      const ids = drawFaults(inc).map((f) => f.id)
      assert.equal(new Set(ids).size, inc.draw)
      ids.forEach((x) => seen.add(x))
    }
    assert.equal(seen.size, inc.faults.length)
  }
  assert.deepEqual(drawFaults(get('inc-market'), () => 0).map((f) => f.id), ['allowed', 'access'])
})

test('XP and the clock', () => {
  const inc = get('inc-blackout') // 4 faults, 14 minutes
  assert.equal(incidentXp(inc, true, 7 * 60_000, 0), 75)
  assert.equal(incidentXp(inc, true, 7 * 60_000 + 1, 0), 60)
  assert.equal(incidentXp(inc, true, 13 * 60_000, 3), 45)
  assert.equal(incidentXp(inc, false, 1000, 0), 10)
  assert.equal(clock(14 * 60_000), '14:00')
  assert.equal(clock(61_000), '1:01')
  assert.equal(clock(1), '0:01')
  assert.equal(clock(-5), '0:00')
})

test('best times: only faster ones count, and transfer codes keep the fastest', () => {
  game.reset()
  assert.equal(game.clearIncident('inc-market', 200), true)
  assert.equal(game.clearIncident('inc-market', 250), false)
  assert.equal(game.get().incidents['inc-market'], 200)
  game.clearIncident('inc-market', 90)
  assert.equal(game.get().incidents['inc-market'], 90)
  const back = decodeSave(encodeSave(game.get())) as Save
  const other = { ...fresh(), incidents: { 'inc-market': 120, 'inc-ospf': 300 } }
  for (const m of [mergeSaves(back, other), mergeSaves(other, back)]) assert.deepEqual(m.incidents, { 'inc-market': 90, 'inc-ospf': 300 })
})
