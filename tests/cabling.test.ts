import './setup'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeRun, rightCable, txPins, why, wiring, type Node } from '../src/game/cabling'
import { allLessons, districts } from '../src/content'
import { fresh, game, mergeSaves } from '../src/game/store'

// Cable Run and the Day 1 / Day 2 missions. Literal answers, Auto MDI-X off.

test('cable run: copper answers with Auto MDI-X off', () => {
  const cases: [Node, Node, string][] = [
    ['switch', 'switch', 'crossover'],
    ['router', 'router', 'crossover'],
    ['pc', 'pc', 'crossover'],
    ['router', 'firewall', 'crossover'],
    ['pc', 'router', 'crossover'],
    ['server', 'router', 'crossover'],
    ['pc', 'switch', 'straight'],
    ['switch', 'pc', 'straight'],
    ['server', 'switch', 'straight'],
    ['router', 'switch', 'straight'],
    ['firewall', 'switch', 'straight'],
  ]
  for (const [a, b, want] of cases) assert.equal(rightCable(a, b, 50), want, `${a}-${b}`)
  assert.equal(txPins('switch'), '3-6')
  for (const n of ['pc', 'server', 'router', 'firewall'] as Node[]) assert.equal(txPins(n), '1-2')
})

test('cable run: distance decides copper, multimode or single-mode', () => {
  assert.equal(rightCable('router', 'router', 100), 'crossover') // 100 m is still copper
  assert.equal(rightCable('router', 'router', 101), 'multimode')
  assert.equal(rightCable('router', 'router', 250), 'multimode')
  assert.equal(rightCable('switch', 'router', 400), 'multimode')
  assert.equal(rightCable('router', 'router', 401), 'singlemode')
  assert.equal(rightCable('router', 'router', 3000), 'singlemode')
})

test('cable run: the uploaded Day 2 lab gets the same answers as a human key', () => {
  const lab: [Node, Node, number, string][] = [
    ['switch', 'switch', 5, 'crossover'], // SW1-SW2 and the other switch pairs
    ['router', 'switch', 5, 'straight'], // R2-SW1
    ['switch', 'pc', 5, 'straight'], // SW3-PC1
    ['switch', 'server', 5, 'straight'], // SW8-SRV1
    ['router', 'router', 50, 'crossover'], // R1-R2
    ['router', 'router', 250, 'multimode'], // R3-R4
    ['router', 'router', 3000, 'singlemode'], // R1-R3
  ]
  for (const [a, b, m, want] of lab) assert.equal(rightCable(a, b, m), want, `${a}-${b} ${m} m`)
})

test('cable run: explanations name the pins and the distance', () => {
  assert.equal(why('pc', 'switch', 10), 'PC sends on 1-2 and Switch receives on 1-2: the same pins, so the wires go straight through.')
  assert.equal(why('switch', 'switch', 10), "Both switches send on pins 3-6. A crossover turns each one's send pins into the other's receive pins.")
  assert.equal(why('pc', 'pc', 10), "Both PCs send on pins 1-2. A crossover turns each one's send pins into the other's receive pins.")
  assert.match(why('router', 'router', 3000), /^3 km is far beyond copper/)
  assert.deepEqual(wiring('crossover'), [
    [1, 3],
    [2, 6],
    [3, 1],
    [6, 2],
  ])
})

test('cable run: every generated link is a sensible run', () => {
  let seq = 0
  const rand = () => (seq = (seq * 9301 + 49297) % 233280) / 233280
  const kinds = new Set<string>()
  for (let r = 0; r < 300; r++)
    for (const l of makeRun(12, rand)) {
      kinds.add(rightCable(l.a, l.b, l.meters))
      if (l.meters > 100) assert.ok(l.a !== 'pc' && l.b !== 'pc' && l.a !== 'server' && l.b !== 'server', 'no fiber runs to end hosts')
    }
  assert.deepEqual([...kinds].sort(), ['crossover', 'multimode', 'singlemode', 'straight'])
})

test('cable run: best score only goes up and survives merges', () => {
  game.reset()
  game.setRunBest(7)
  game.setRunBest(4)
  assert.equal(game.get().runBest, 7)
  assert.equal(mergeSaves({ ...fresh(), runBest: 9 }, { ...fresh(), runBest: 5 }).runBest, 9)
})

test('undercity opens with devices, and Crossed Wires follows Cut Wires', () => {
  const ids = districts[0].lessons.map((l) => l.id)
  assert.deepEqual(ids.slice(0, 4), ['u0-devices', 'u1-models', 'u2-cables', 'u2-pins'])
  assert.equal(allLessons.find((l) => l.id === 'u0-devices')!.challenges.length, 7)
  assert.equal(allLessons.find((l) => l.id === 'u2-pins')!.challenges.length, 10)
})
