import './setup'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { allLessons, districts } from '../src/content'
import { designs } from '../src/content/designs'
import {
  type DesignMission,
  type Report,
  capacity,
  cost,
  designXp,
  hire,
  loadDraft,
  parseBlock,
  place,
  saveDraft,
  starsFor,
  startNet,
  stressTest,
  type,
  weakPoints,
} from '../src/game/design'
import { type Cfg, applyCfg } from '../src/game/incident'
import type { Sandbox } from '../src/game/sandbox/model'
import { connect } from '../src/game/sandbox/ops'
import { decodeSave, encodeSave, fresh, game, mergeSaves, type Save } from '../src/game/store'

// Design missions. One reference design per mission proves it can be won for exactly the par cost;
// the wrong designs prove the stress test catches the mistakes the missions are about.

const get = (id: string) => designs.find((d) => d.id === id)!
const PORT = ['g0/0', 'g0/1', 'g0/2', 'g0/3']

/** Place routers and switches, cable in order (first free port each, as on the canvas), then configure. */
function build(m: DesignMission, routers: number, switches: number, cables: string[], cfg: Cfg[]): Sandbox {
  let sb = startNet(m)
  for (let i = 0; i < routers + switches; i++) sb = place(sb, i < routers ? 'router' : 'switch', 50, 30).sb
  const id = (name: string) => sb.devices.find((d) => d.name === name)!.id
  for (const c of cables) {
    const r = connect(sb, id(c.split(' ')[0]), id(c.split(' ')[1]))
    assert.equal(r.error, undefined, c)
    sb = r.sb
  }
  return applyCfg(
    sb,
    cfg.map(([d, ...lines]) => [id(d), ...lines] as Cfg),
  )
}

const ip = (port: string, addr: string, mask: string) => [`interface ${port}`, `ip address ${addr} ${mask}`, 'no shutdown']
const sub = (n: number, addr: string, mask: string) => [`interface g0/0.${n}`, `encapsulation dot1q ${n}`, `ip address ${addr} ${mask}`]
const access = (n: number, vlan: number) => [`interface fa0/${n}`, `switchport access vlan ${vlan}`]
const trunk = (...n: number[]) => n.flatMap((x) => [`interface fa0/${x}`, 'switchport mode trunk'])
const M = { 23: '255.255.254.0', 24: '255.255.255.0', 25: '255.255.255.128', 26: '255.255.255.192', 27: '255.255.255.224', 30: '255.255.255.252' }

const clinic = (extra: Cfg[] = []) =>
  build(get('des-clinic'), 1, 1, ['R1 SW1', 'STAFF1 SW1', 'CAM1 SW1', 'GUEST1 SW1'], [
    ['SW1', ...trunk(1), ...access(2, 10), ...access(3, 20), ...access(4, 30)],
    ['R1', 'interface g0/0', 'no shutdown', ...sub(10, '192.168.50.1', M[25]), ...sub(20, '192.168.50.129', M[26]), ...sub(30, '192.168.50.193', M[27])],
    ['STAFF1', 'ip 192.168.50.10/25 192.168.50.1'],
    ['CAM1', 'ip 192.168.50.130/26 192.168.50.129'],
    ['GUEST1', 'ip 192.168.50.194/27 192.168.50.193'],
    ...extra,
  ])

const TOWER_CABLES = ['SW1 SW2', 'SW2 SW3', 'SW3 SW1', 'R1 SW1', 'SALES1 SW1', 'OPS1 SW1', 'SALES2 SW2', 'OPS2 SW3']
const tower = (cables = TOWER_CABLES, extra: Cfg[] = []) => {
  const sw = (n: number) => ['vlan 10', 'vlan 20', 'interface vlan 20', `ip address 172.20.10.${n + 1} ${M[25]}`, 'no shutdown', 'exit', 'ip default-gateway 172.20.10.1']
  return build(get('des-tower'), 1, 3, cables, [
    ['SW1', ...sw(1), ...trunk(1, 2, 3), ...access(4, 10), ...access(5, 20)],
    ['SW2', ...sw(2), ...trunk(1, 2), ...access(3, 10)],
    ['SW3', ...sw(3), ...trunk(1, 2), ...access(3, 20)],
    ['R1', 'interface g0/0', 'no shutdown', ...sub(10, '172.20.8.1', M[23]), ...sub(20, '172.20.10.1', M[25])],
    ['SALES1', 'ip 172.20.8.11/23 172.20.8.1'],
    ['SALES2', 'ip 172.20.8.12/23 172.20.8.1'],
    ['OPS1', 'ip 172.20.10.11/25 172.20.10.1'],
    ['OPS2', 'ip 172.20.10.12/25 172.20.10.1'],
    ...extra,
  ])
}

const OSPF = (net: string, wild: string) => ['router ospf 1', `network ${net} ${wild} area 0`]
const DEPOT_CABLES = ['R1 SW1', 'R2 SW2', 'R3 SW3', 'OFFICE1 SW1', 'DOCK1 SW2', 'MINE1 SW3', 'R1 R2', 'R1 R3', 'R2 R3']
const depots = (routing: Cfg[], cables = DEPOT_CABLES) =>
  build(get('des-depots'), 3, 3, cables, [
    ['R1', ...ip('g0/0', '10.60.0.1', M[23]), ...ip('g0/1', '10.60.3.1', M[30]), ...ip('g0/2', '10.60.3.5', M[30])],
    ['R2', ...ip('g0/0', '10.60.2.1', M[25]), ...ip('g0/1', '10.60.3.2', M[30]), ...ip('g0/2', '10.60.3.9', M[30])],
    ['R3', ...ip('g0/0', '10.60.2.129', M[25]), ...ip('g0/1', '10.60.3.6', M[30]), ...ip('g0/2', '10.60.3.10', M[30])],
    ['OFFICE1', 'ip 10.60.0.10/23 10.60.0.1'],
    ['DOCK1', 'ip 10.60.2.10/25 10.60.2.1'],
    ['MINE1', 'ip 10.60.2.130/25 10.60.2.129'],
    ...routing,
  ])
const depotsOspf = ['R1', 'R2', 'R3'].map((r) => [r, ...OSPF('10.60.0.0', '0.0.3.255')] as Cfg)
const depotsStatic = (backup: boolean): Cfg[] => {
  const nets = { R1: `10.60.0.0 ${M[23]}`, R2: `10.60.2.0 ${M[25]}`, R3: `10.60.2.128 ${M[25]}` }
  const hop = { R1: { R2: '10.60.3.2', R3: '10.60.3.6' }, R2: { R1: '10.60.3.1', R3: '10.60.3.10' }, R3: { R1: '10.60.3.5', R2: '10.60.3.9' } } as Record<string, Record<string, string>>
  return Object.entries(hop).map(([r, to]) => {
    const [a, b] = Object.keys(to)
    const lines = [`ip route ${nets[a as 'R1']} ${to[a]}`, `ip route ${nets[b as 'R1']} ${to[b]}`]
    if (backup) lines.push(`ip route ${nets[a as 'R1']} ${to[b]} 5`, `ip route ${nets[b as 'R1']} ${to[a]} 5`)
    return [r, ...lines] as Cfg
  })
}

const DEFAULT = 'ip route 0.0.0.0 0.0.0.0'
const edge = (routes: string[], srv = 26) =>
  build(get('des-edge'), 1, 1, ['R1 SW1', 'DESK1 SW1', 'SRV1 SW1', 'R1 ISP1', 'R1 ISP2'], [
    ['SW1', ...trunk(1), ...access(2, 10), ...access(3, 20)],
    [
      'R1',
      ...['interface g0/0', 'no shutdown'],
      ...sub(10, '10.70.0.1', M[25]),
      ...sub(20, '10.70.0.129', M[srv as 26]),
      ...ip('g0/1', '198.51.100.2', M[30]),
      ...ip('g0/2', '203.0.113.2', M[30]),
      ...routes,
    ],
    ['DESK1', 'ip 10.70.0.10/25 10.70.0.1'],
    ['SRV1', `ip 10.70.0.140/${srv} 10.70.0.129`],
  ])

// R1 headquarters (ISP1), R2 east (ISP2), R3 west.
const core = (routes: Record<'R1' | 'R2' | 'R3', string[]>) =>
  build(get('des-core'), 3, 3, ['R1 SW1', 'R2 SW2', 'R3 SW3', 'STAFF1 SW1', 'SRV1 SW1', 'EAST1 SW2', 'WEST1 SW3', 'R1 R2', 'R1 R3', 'R2 R3', 'R1 ISP1', 'R2 ISP2'], [
    ['SW1', ...trunk(1), ...access(2, 10), ...access(3, 20)],
    [
      'R1',
      ...['interface g0/0', 'no shutdown'],
      ...sub(10, '10.80.0.1', M[24]),
      ...sub(20, '10.80.1.1', M[26]),
      ...ip('g0/1', '10.80.1.193', M[30]),
      ...ip('g0/2', '10.80.1.197', M[30]),
      ...ip('g0/3', '198.51.100.2', M[30]),
      ...OSPF('10.80.0.0', '0.0.1.255'),
      ...routes.R1,
    ],
    [
      'R2',
      ...ip('g0/0', '10.80.1.65', M[26]),
      ...ip('g0/1', '10.80.1.194', M[30]),
      ...ip('g0/2', '10.80.1.201', M[30]),
      ...ip('g0/3', '203.0.113.2', M[30]),
      ...OSPF('10.80.0.0', '0.0.1.255'),
      ...routes.R2,
    ],
    [
      'R3',
      ...ip('g0/0', '10.80.1.129', M[26]),
      ...ip('g0/1', '10.80.1.198', M[30]),
      ...ip('g0/2', '10.80.1.202', M[30]),
      ...OSPF('10.80.0.0', '0.0.1.255'),
      ...routes.R3,
    ],
    ['STAFF1', 'ip 10.80.0.10/24 10.80.0.1'],
    ['SRV1', 'ip 10.80.1.10/26 10.80.1.1'],
    ['EAST1', 'ip 10.80.1.70/26 10.80.1.65'],
    ['WEST1', 'ip 10.80.1.130/26 10.80.1.129'],
  ])
const coreRoutes = {
  R1: [`${DEFAULT} 198.51.100.1`, `${DEFAULT} 10.80.1.194 10`],
  R2: [`${DEFAULT} 203.0.113.1`, `${DEFAULT} 10.80.1.193 10`],
  R3: [`${DEFAULT} 10.80.1.197`, `${DEFAULT} 10.80.1.201 10`],
}
const edgeRoutes = [`${DEFAULT} 198.51.100.1`, `${DEFAULT} 203.0.113.1 10`]

const reference: Record<string, () => Sandbox> = {
  'des-clinic': () => clinic(),
  'des-tower': () => tower(),
  'des-depots': () => depots(depotsOspf),
  'des-edge': () => edge(edgeRoutes),
  'des-core': () => core(coreRoutes),
}

const bad = (r: Report) => r.findings.filter((f) => !f.ok).map((f) => `${f.group}: ${f.label}${f.detail ? ` | ${f.detail}` : ''}`)
/** The report fails, and every failure matches. */
function fails(id: string, sb: Sandbox, ...patterns: RegExp[]) {
  const list = bad(stressTest(get(id), sb))
  assert.ok(list.length, 'nothing was caught')
  for (const p of patterns) assert.ok(list.some((x) => p.test(x)), `${p} not in:\n${list.join('\n')}`)
  for (const x of list) assert.ok(patterns.some((p) => p.test(x)), `unexpected: ${x}`)
}

for (const m of designs) {
  test(`${m.id}: can be won, for exactly the par cost`, () => {
    assert.ok(allLessons.some((l) => l.id === m.requires))
    assert.ok(districts.some((d) => d.id === m.district))
    assert.ok(m.par <= m.budget)
    for (const pc of m.segments.flatMap((s) => s.members)) assert.ok(m.flows.some((f) => f.includes(pc)), `${pc} is in no flow`)
    const sb = reference[m.id]()
    const r = stressTest(m, sb)
    assert.deepEqual(bad(r), [])
    assert.ok(r.ok)
    assert.equal(cost(m, sb), m.par)
    if (m.survive.cut) assert.ok(r.findings.some((f) => f.group === 'failure'))
  })

  test(`${m.id}: an empty canvas costs nothing and fails without crashing`, () => {
    const sb = startNet(m)
    const r = stressTest(m, sb)
    assert.equal(cost(m, sb), 0)
    assert.equal(r.ok, false)
    assert.equal(r.stopped, true)
    assert.ok(r.findings.every((f) => f.group !== 'growth' && f.group !== 'failure'))
  })
}

test('clinic: equal quarters are too small, and one flat network is not three groups', () => {
  const quarters = clinic([
    ['R1', 'interface g0/0.10', `ip address 192.168.50.1 ${M[26]}`],
    ['STAFF1', 'ip 192.168.50.10/26 192.168.50.1'],
  ])
  fails('des-clinic', quarters, /STAFF: room for 100.*leaves 61/)
  const flat = clinic([['SW1', ...access(3, 10), ...access(4, 10)]])
  fails('des-clinic', flat, /own broadcast domain/, /used twice/, /^day/)
})

test('clinic: a PC cabled straight to the router works today and fails the growth plan', () => {
  const sb = build(get('des-clinic'), 1, 1, ['STAFF1 R1', 'R1 SW1', 'CAM1 SW1', 'GUEST1 R1'], [
    ['R1', ...ip('g0/0', '192.168.50.1', M[25]), ...ip('g0/1', '192.168.50.129', M[26]), ...ip('g0/2', '192.168.50.193', M[27])],
    ['STAFF1', 'ip 192.168.50.10/25 192.168.50.1'],
    ['CAM1', 'ip 192.168.50.130/26 192.168.50.129'],
    ['GUEST1', 'ip 192.168.50.194/27 192.168.50.193'],
  ])
  fails('des-clinic', sb, /growth: STAFF.*not cabled to a switch/, /growth: GUESTS.*not cabled to a switch/)
})

test('clinic: overlaps, foreign addresses, and a blown budget are caught', () => {
  fails('des-clinic', clinic([['CAM1', 'ip 192.168.50.130/25 192.168.50.129']]), /overlap/, /^day/)
  fails(
    'des-clinic',
    clinic([
      ['R1', 'interface g0/0.30', `ip address 10.9.9.1 ${M[27]}`],
      ['GUEST1', 'ip 10.9.9.2/27 10.9.9.1'],
    ]),
    /Every address comes from 192.168.50.0\/24/,
  )
  let sb = clinic()
  sb = place(sb, 'switch', 10, 10).sb
  sb = place(sb, 'switch', 10, 10).sb
  fails('des-clinic', sb, /^cost: 1740 of 1500/)
})

test('tower: a chain breaks on any cut, and a VLAN missing on the detour shows only then', () => {
  const m = get('des-tower')
  const chain = tower(['SW1 SW2', 'SW2 SW3', 'R1 SW1', 'SALES1 SW1', 'OPS1 SW1', 'SALES2 SW2', 'OPS2 SW3'], [
    ['SW1', 'interface fa0/3', 'switchport mode access', 'switchport access vlan 10', 'interface fa0/4', 'switchport access vlan 20', 'interface fa0/2', 'switchport mode trunk'],
    ['SW3', 'interface fa0/2', 'switchport mode access', 'switchport access vlan 20'],
  ])
  const r = stressTest(m, chain)
  assert.equal(r.stopped, false)
  assert.equal(r.findings.filter((f) => f.group === 'failure' && !f.ok).length, 2)
  // Sales has nobody on SW3, so the missing VLAN is invisible until SW1 to SW2 is cut.
  fails('des-tower', tower(TOWER_CABLES, [['SW3', 'no vlan 10']]), /^failure: Cable cut: SW1 – SW2/)
})

test('tower: switches must answer, from every floor', () => {
  fails('des-tower', tower(TOWER_CABLES, [['SW3', 'no vlan 20']]), /used twice/, /^day/)
  fails('des-tower', tower(TOWER_CABLES, [['SW2', 'interface vlan 20', 'shutdown']]), /OPS1 reaches SW2/)
  const shared = tower([...TOWER_CABLES.slice(0, 7), 'OPS2 SW2'], [['SW2', ...access(4, 20)]])
  fails('des-tower', shared, /Every floor has its own switch/)
})

test('depots: floating statics pass too; plain statics and a two-line chain do not', () => {
  assert.deepEqual(bad(stressTest(get('des-depots'), depots(depotsStatic(true)))), [])
  fails('des-depots', depots(depotsStatic(false)), /^failure: Cable cut: R1 – R2/, /^failure: Cable cut: R1 – R3/, /^failure: Cable cut: R2 – R3/)
  fails('des-depots', depots(depotsOspf, DEPOT_CABLES.slice(0, 8)), /^failure: Cable cut: R1 – R2/, /^failure: Cable cut: R1 – R3/)
})

test('depots: a cheap cable between two towns is spotted', () => {
  fails('des-depots', depots(depotsOspf, [...DEPOT_CABLES, 'SW1 SW2']), /only joined by leased lines/, /own broadcast domain/)
})

test('edge: no backup, wrong preference, and a /27 for 30 servers', () => {
  fails('des-edge', edge(edgeRoutes.slice(0, 1)), /^failure: Cable cut: R1 – ISP1/)
  fails('des-edge', edge([`${DEFAULT} 198.51.100.1 10`, `${DEFAULT} 203.0.113.1`]), /ISP2 stays idle/)
  fails('des-edge', edge(edgeRoutes, 27), /SERVERS: room for 30.*leaves 29/)
})

test('core: two routers whose backups point at each other loop after a cut', () => {
  const loop = core({ ...coreRoutes, R2: [`${DEFAULT} 10.80.1.193`, `${DEFAULT} 203.0.113.1 10`] })
  fails('des-core', loop, /^failure: Cable cut: R1 – ISP1.*routing loop/)
  const noBackup = core({ ...coreRoutes, R3: coreRoutes.R3.slice(0, 1) })
  fails('des-core', noBackup, /^failure: R1 loses power/, /^failure: Cable cut: R1 – R3/)
})

test('the weak points that are left are named, worst first', () => {
  const list = weakPoints(get('des-edge'), reference['des-edge']())
  assert.deepEqual(list.map((x) => x.name).sort(), ['R1', 'R1 – SW1', 'SW1'])
  assert.ok(list.every((x) => x.lost === 3))
  assert.ok(!weakPoints(get('des-tower'), reference['des-tower']()).some((x) => /SW\d – SW\d/.test(x.name)))
})

test('the provider’s devices can be read but not changed', () => {
  const m = get('des-edge')
  const sb = startNet(m)
  assert.match(type(m, sb, 'ISP1', { m: 'exec' }, 'show ip route').out[0].text, /192\.0\.2\.0/)
  for (const [id, cmd] of [['ISP1', 'conf t'], ['WEB', 'ip 10.0.0.1/24']]) {
    const r = type(m, sb, id, { m: 'exec' }, cmd)
    assert.match(r.out[0].text, /Access denied/)
    assert.equal(r.sb, sb)
    assert.deepEqual(r.mode, { m: 'exec' })
  }
})

test('capacity leaves out the gateway and every other infrastructure address', () => {
  const subnet = parseBlock('172.20.10.0/25')
  assert.equal(capacity([], subnet), 125)
  const sb = reference['des-tower']()
  const all = sb.devices.flatMap((d) => Object.values(d.ifaces).flatMap((i) => (i.ip ? [{ d, ip: i.ip }] : [])))
  assert.equal(capacity(all, subnet), 126 - 4) // router and three switches
  assert.equal(capacity([], parseBlock('10.0.0.0/30')), 1)
})

test('a new device takes a free port with the same settings and a free address', () => {
  const sb = hire(clinic(), 'CAM1', 'NEW1') as Sandbox
  const pc = sb.devices.find((d) => d.id === 'NEW1')!
  assert.equal(pc.ifaces.fastethernet0.ip!.addr, parseBlock('192.168.50.190/26').addr)
  const sw = sb.devices.find((d) => d.name === 'SW1')!
  assert.equal(sw.ifaces['fastethernet0/5'].accessVlan, 20)
})

test('stars and XP', () => {
  const m = get('des-clinic')
  assert.equal(starsFor(m, m.par, 2), 3)
  assert.equal(starsFor(m, m.par + 1, 2), 2)
  assert.equal(starsFor(m, m.budget, 3), 1)
  assert.equal(designXp(m, true, 3, 0), 60)
  assert.equal(designXp(m, true, 1, 3), 25)
  assert.equal(designXp(m, false, 3, 0), 10)
})

beforeEach(() => localStorage.clear())
test('drafts are kept per mission and can be dropped', () => {
  const [a, b] = designs
  const draft = { sb: startNet(a), tests: 2, hints: 1 }
  assert.equal(loadDraft(a), undefined)
  saveDraft(a.id, draft)
  saveDraft(b.id, { sb: startNet(b), tests: 0, hints: 0 })
  assert.deepEqual(loadDraft(a), draft)
  saveDraft(a.id)
  assert.equal(loadDraft(a), undefined)
  assert.ok(loadDraft(b))
  saveDraft()
  assert.equal(loadDraft(b), undefined)
  localStorage.setItem('neon-grid-designs-v1', '{oops')
  assert.equal(loadDraft(a), undefined)
})

test('results keep the most stars and the lowest cost, and travel in transfer codes', () => {
  game.reset()
  assert.equal(game.clearDesign('des-clinic', { stars: 3, cost: 1160 }), true)
  assert.equal(game.clearDesign('des-clinic', { stars: 1, cost: 1140 }), false)
  assert.deepEqual(game.get().designs['des-clinic'], { stars: 3, cost: 1140 })
  const back = decodeSave(encodeSave(game.get())) as Save
  const other = { ...fresh(), designs: { 'des-clinic': { stars: 2, cost: 1100 }, 'des-edge': { stars: 1, cost: 1800 } } }
  for (const m of [mergeSaves(back, other), mergeSaves(other, back)])
    assert.deepEqual(m.designs, { 'des-clinic': { stars: 3, cost: 1100 }, 'des-edge': { stars: 1, cost: 1800 } })
})
