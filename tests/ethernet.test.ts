import './setup'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { COPPER, COPPER_LENGTH, matchBoard } from '../src/game/ethernet'
import { decodeSave, encodeSave, game, mergeSaves, type Save } from '../src/game/store'

test('cable match: the copper table is pinned, slowest to fastest', () => {
  assert.deepEqual(
    COPPER.map((c) => [c.speed, c.name, c.ieee, c.informal]),
    [
      ['10 Mbps', 'Ethernet', '802.3i', '10BASE-T'],
      ['100 Mbps', 'Fast Ethernet', '802.3u', '100BASE-T'],
      ['1 Gbps', 'Gigabit Ethernet', '802.3ab', '1000BASE-T'],
      ['10 Gbps', '10 Gig Ethernet', '802.3an', '10GBASE-T'],
    ],
  )
  assert.equal(COPPER_LENGTH, '100 m')
})

test('cable match: the memory trick spells the real IEEE letters', () => {
  for (const c of COPPER) {
    assert.equal(c.ieee, `802.3${c.letters}`)
    assert.ok(c.hook.toLowerCase().startsWith(c.letters), `${c.hook} does not carry ${c.letters}`)
  }
})

test('cable match: every board holds all four rows on both sides and is never already lined up', () => {
  const seen = new Set<string>()
  for (let n = 0; n < 1000; n++) {
    const b = matchBoard(n)
    assert.deepEqual([...b.left].sort(), [0, 1, 2, 3])
    assert.deepEqual([...b.right].sort(), [0, 1, 2, 3])
    assert.notDeepEqual(b.left, b.right)
    assert.notEqual(b.columns[0], b.columns[1])
    b.columns.forEach((c) => seen.add(c))
  }
  assert.deepEqual([...seen].sort(), ['ieee', 'informal', 'name', 'speed'])
})

test('cable match: best score only goes up, and survives transfer codes and merges', () => {
  game.reset()
  game.setCableBest(12)
  game.setCableBest(7)
  assert.equal(game.get().cableBest, 12)
  const back = decodeSave(encodeSave(game.get())) as Save
  assert.equal(back.cableBest, 12)
  const old = { ...game.get(), cableBest: undefined } as unknown as Save // a save from before the drill existed
  assert.equal(mergeSaves(old, back).cableBest, 12)
  assert.equal(mergeSaves(back, old).cableBest, 12)
})
