import './setup'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allLessons, districts } from '../src/content'
import { codex, flatCodex } from '../src/content/codex'

const lessonIds = new Set(allLessons.map((l) => l.id))

test('missions: unique ids and well-formed challenges', () => {
  assert.equal(lessonIds.size, allLessons.length)
  for (const l of allLessons)
    for (const c of l.challenges) {
      const where = `${l.id}: ${c.prompt.slice(0, 50)}`
      if (c.type === 'mcq' || c.type === 'fill') {
        assert.ok(c.answer >= 0 && c.answer < c.options.length, `bad answer index, ${where}`)
        assert.equal(new Set(c.options).size, c.options.length, `duplicate options, ${where}`)
      }
      if (c.type === 'order') assert.equal(new Set(c.items).size, c.items.length, `duplicate items, ${where}`)
      if (c.type === 'match') {
        assert.equal(new Set(c.pairs.map((p) => p[0])).size, c.pairs.length, `duplicate left side, ${where}`)
        assert.equal(new Set(c.pairs.map((p) => p[1])).size, c.pairs.length, `duplicate right side, ${where}`)
      }
      if (c.type === 'terminal' || c.type === 'sprint') assert.ok(c.accept.length, `no accepted answer, ${where}`)
      assert.ok(c.explain.trim(), `no explanation, ${where}`)
    }
})

test('five districts, every one with a boss', () => {
  assert.equal(districts.length, 5)
  for (const d of districts) assert.ok(d.boss, `${d.id} has no boss`)
})

test('codex: unique ids, valid flows, real missions', () => {
  const all = flatCodex()
  const ids = all.map((x) => x.node.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(codex.length, 7)
  for (const { node } of all) {
    if (node.lesson) assert.ok(lessonIds.has(node.lesson), `${node.id} links unknown mission ${node.lesson}`)
    if (node.steps) {
      assert.ok(node.actors?.length, `${node.id} has steps but no actors`)
      for (const s of node.steps) assert.ok(s.from < node.actors!.length && s.to < node.actors!.length, `${node.id} step points past its actors`)
    }
  }
})
