import './setup'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allLessons } from '../src/content'
import { decisionLabs, labEntries, labs } from '../src/content/allLabs'
import { canonIfaces, labMatch, runLine, type ConsoleState, type FixState } from '../src/game/labsim'
import type { Lab, LabDevice } from '../src/game/types'

const lessonIds = new Set(allLessons.map((l) => l.id))
const EXEC: ConsoleState = { mode: 'exec' }
const START: FixState = { progress: 0, fixed: false }
const isIosDev = (d: LabDevice) => d.kind === 'router' || d.kind === 'switch'
/** Cut every keyword to 3 letters, as a real engineer types. Values and names stay whole. */
const short = (c: string) => c.split(' ').map((w) => (/\d|:|[A-Z]/.test(w) || w.length < 4 ? w : w.slice(0, 3))).join(' ')

function play(lab: Lab, d: LabDevice, cmds: string[], fix = START) {
  let st = EXEC
  let out: ReturnType<typeof runLine>['out'] = []
  for (const c of cmds) {
    const r = runLine(lab, d, st, fix, c)
    st = r.st
    fix = r.fix
    out = r.out
  }
  return { st, fix, out }
}

test('interface names and IOS keywords shorten like the real CLI', () => {
  assert.equal(canonIfaces('int gi 0/1'), 'int gigabitethernet0/1')
  assert.equal(canonIfaces('sh int f0/5 status'), 'sh int fastethernet0/5 status')
  const cases: [string, string, boolean][] = [
    ['int g0/1', 'interface gigabitethernet0/1', true],
    ['int g0/10', 'interface g0/1', false],
    ['int g0/1', 'interface g0/10', false],
    ['sh ip int g0/0', 'show ip interface brief', false],
    ['sw tr al vl add 20', 'switchport trunk allowed vlan add 20', true],
    ['ip route 192.168.1.0 255.255.255.0 10.0.12', 'ip route 192.168.1.0 255.255.255.0 10.0.12.1', false],
    ['s', 'shutdown', false],
  ]
  for (const [t, a, want] of cases) assert.equal(labMatch(t, a), want, `${t} vs ${a}`)
})

for (const lab of labs) {
  test(`lab ${lab.id}: wiring, show commands, fix, alternatives and traps`, () => {
    const dev = (id: string) => lab.devices.find((d) => d.id === id)
    assert.ok(lessonIds.has(lab.requires), 'unlocking mission exists')
    for (const id of lab.trip) assert.ok(dev(id), `trip device ${id}`)
    assert.ok(lab.breakAt >= 0 && lab.breakAt < lab.trip.length, 'breakAt in range')
    for (const l of lab.links) assert.ok(dev(l.a) && dev(l.b), 'link endpoints exist')
    const d = dev(lab.fix.device)!
    assert.ok(d, 'fix device exists')

    for (const [id, shows] of Object.entries(lab.consoles)) {
      const dd = dev(id)!
      assert.ok(dd, `console device ${id}`)
      for (const s of shows) {
        assert.equal(play(lab, dd, [s.cmd]).out[0]?.text, s.before, `show: ${s.cmd}`)
        if (isIosDev(dd)) assert.equal(play(lab, dd, [short(s.cmd)]).out[0]?.text, s.before, `short show: ${short(s.cmd)}`)
      }
    }

    const seq = ['configure terminal', ...lab.fix.context, ...lab.fix.steps.map((s) => s[0])]
    assert.ok(play(lab, d, seq).fix.fixed, 'fix applies in full form')
    assert.ok(play(lab, d, seq.map(short)).fix.fixed, 'fix applies when abbreviated')

    lab.fix.steps.forEach((step, i) => {
      for (const alt of step) {
        const r = play(lab, d, ['conf t', ...lab.fix.context, alt], { progress: i, fixed: false })
        assert.equal(r.fix.progress, i + 1, `alternative accepted: ${alt}`)
      }
    })
    if (lab.fix.context.length) assert.equal(play(lab, d, ['conf t', lab.fix.steps[0][0]]).fix.progress, 0, 'needs the right sub-mode')

    for (const t of lab.fix.traps ?? [])
      for (const m of t.match) {
        const r = play(lab, d, ['conf t', ...lab.fix.context, m])
        assert.equal(r.fix.progress, 0, `trap does not apply: ${m}`)
        assert.equal(r.out[0]?.text, t.out, `trap explains: ${m}`)
      }
  })
}

test('decision labs: four options, exactly one right, every option explained', () => {
  assert.equal(decisionLabs.length, 2)
  for (const l of decisionLabs) {
    assert.ok(lessonIds.has(l.requires))
    for (const s of l.scenarios) {
      assert.equal(s.options.length, 4, `${l.id}: ${s.title}`)
      assert.equal(s.options.filter((o) => o.ok).length, 1, `${l.id}: ${s.title}`)
      for (const o of s.options) assert.ok(o.why.length >= 20, `${l.id}: ${s.title} has a thin why`)
    }
  }
  const ids = labEntries.map((l) => l.id)
  assert.equal(new Set(ids).size, ids.length)
})

test('lab-floating: floating static traps AD 1-110 and only AD 111-255 is accepted', () => {
  const lab = labs.find((l) => l.id === 'lab-floating')!
  assert.ok(lab, 'lab-floating exists')
  const d = lab.devices.find((x) => x.id === lab.fix.device)!
  assert.ok(d, 'fix device exists')
  const route = (ad: string) => `ip route 0.0.0.0 0.0.0.0 198.51.100.1 ${ad}`
  const TRAP = '% An AD of 110 or less still ties or beats OSPF (110). The backup must have a HIGHER AD, like 200.'

  // OSPF's AD is 110: a static at 110 ties it and below 110 beats it, so the fix must not install.
  for (let ad = 1; ad <= 110; ad++) {
    const r = play(lab, d, ['conf t', ...lab.fix.context, route(String(ad))])
    assert.equal(r.fix.progress, 0, `AD ${ad} must not count as the fix`)
    assert.equal(r.fix.fixed, false, `AD ${ad} must not fix the lab`)
    assert.equal(r.out[0]?.text, TRAP, `AD ${ad} gets the threshold explanation`)
  }
  // 111 is the first distance that floats behind OSPF (110); 255 is the IOS maximum.
  for (let ad = 111; ad <= 255; ad++) {
    const r = play(lab, d, ['conf t', ...lab.fix.context, route(String(ad))])
    assert.equal(r.fix.progress, 1, `AD ${ad} is accepted as the fix`)
  }
  // No AD at all is AD 1 — a trap, not a silent default.
  const bare = play(lab, d, ['conf t', ...lab.fix.context, 'ip route 0.0.0.0 0.0.0.0 198.51.100.1'])
  assert.equal(bare.fix.progress, 0)
  assert.match(bare.out[0]?.text ?? '', /AD 1/)
})
