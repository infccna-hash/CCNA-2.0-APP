import { t, tn } from '../i18n'
import { type Cfg, buildNet } from './incident'
import { type CliResult, type Mode, run } from './sandbox/cli'
import {
  type Device,
  type IpAddr,
  type Kind,
  type Link,
  type Sandbox,
  freePort,
  ipStr,
  lenMask,
  maskLen,
  netOf,
  newDevice,
  parseIp,
  peerOf,
  prettyIf,
  sameNet,
} from './sandbox/model'
import { type WalkFail, dev, l2Reach, l3Up, ping, walk } from './sandbox/net'
import { addDevice, removeDevice } from './sandbox/ops'

// Design missions: a client's needs, a budget and a growth plan. The player chooses the topology and the
// address plan and builds it on the Free Build engine. The stress test then really adds users, cuts cables
// and kills routers, and pings again. Nothing compares the build with a model answer: any design that holds wins.

export interface Segment {
  name: string
  now: number // devices on day one
  hosts: number // devices to plan for
  members: string[] // the client's PCs that stand for this group
}

export interface DesignMission {
  id: string
  title: string
  requires: string // lesson id that unlocks it
  district: string
  brief: string
  needs: string[]
  block: string // the only addresses the client may use, e.g. 10.10.0.0/24
  budget: number
  par: number // cost of a lean design that holds
  xp: number
  devices: { name: string; kind: Kind; x: number; y: number; locked?: true }[] // locked: the provider's
  links: [string, string][] // cabled from the start, between locked devices
  setup: Cfg[]
  segments: Segment[]
  flows: [string, string][] // who must reach whom
  /** PCs per place. Floors need a switch each; towns can only be joined by leased lines between routers. */
  places?: { kind: 'floor' | 'town'; groups: string[][] }
  manageFrom?: string // this PC must reach every switch's management address
  avoid?: { from: string; to: string; device: string } // the backup path must stay idle while the main one is up
  survive: { cut?: 'switch' | 'line'; kill?: 'router' }
  hints: [string, string, string]
  review: string[] // the design lessons, shown once it holds
}

export const PRICE: Record<Kind, number> = { router: 800, switch: 300, pc: 0 }
export const LINE_PRICE = 200 // a leased line, router to router
export const CABLE_PRICE = 10
export const DESIGN_MAX = 16 // devices on the canvas, the client's and the provider's included

export const startNet = (m: DesignMission) => buildNet(m)

const isLocked = (m: DesignMission, id: string) => m.devices.some((d) => d.locked && d.name === id)
export const isFixed = (m: DesignMission, id: string) => m.devices.some((d) => d.name === id)
export const linkFixed = (m: DesignMission, l: Link) => isLocked(m, l.a.dev) && isLocked(m, l.b.dev)

const kindOf = (sb: Sandbox, id: string) => dev(sb, id)?.kind
const isLine = (sb: Sandbox, l: Link) => kindOf(sb, l.a.dev) === 'router' && kindOf(sb, l.b.dev) === 'router'

/** A free spot below the provider's row: routers above switches, one column per site. */
export function spotFor(sb: Sandbox, kind: Kind) {
  const free = (x: number, y: number) => sb.devices.every((d) => Math.hypot(d.x - x, d.y - y) > 9)
  for (const y of kind === 'router' ? [23, 12] : [43, 33]) for (const x of [50, 18, 82, 34, 66]) if (free(x, y)) return { x, y }
  for (let y = 20; y <= 50; y += 10) for (let x = 10; x <= 90; x += 10) if (free(x, y)) return { x, y }
  return { x: 50, y: 33 }
}

/** Place a router or switch, named R1, R2... by what the player has placed (not counting the provider's). */
export function place(sb: Sandbox, kind: Kind, x: number, y: number) {
  const r = addDevice(sb, kind, x, y, DESIGN_MAX)
  const d = r.sb.devices.find((x) => x.id === r.id)
  if (d) {
    const prefix = kind === 'router' ? 'R' : 'SW'
    let n = 1
    while (sb.devices.some((x) => x.name === `${prefix}${n}`)) n++
    d.name = `${prefix}${n}`
  }
  return r
}

export function cost(m: DesignMission, sb: Sandbox) {
  let sum = 0
  for (const d of sb.devices) if (!isFixed(m, d.id)) sum += PRICE[d.kind]
  for (const l of sb.links) if (!linkFixed(m, l)) sum += isLine(sb, l) ? LINE_PRICE : CABLE_PRICE
  return sum
}

/** Run a console line. The provider's devices can be looked at, not changed. */
export function type(m: DesignMission, sb: Sandbox, id: string, mode: Mode, raw: string): CliResult {
  const r = run(sb, id, mode, raw)
  if (!isLocked(m, id) || (r.mode.m === 'exec' && JSON.stringify(r.sb) === JSON.stringify(sb))) return r
  return { sb, mode: { m: 'exec' }, out: [{ text: '% Access denied: this device belongs to the provider.', tone: 'err' }] }
}

// ---------- Stress test ----------
export type Group = 'cost' | 'plan' | 'day' | 'growth' | 'failure'

export interface Finding {
  group: Group
  ok: boolean
  label: string
  detail?: string
  sb?: Sandbox // the network as it was during this check, when the test changed it
  path?: string[] // where the first broken ping went
  dead?: { cut: Link } | { kill: string }
}

export interface Report {
  findings: Finding[]
  /** Day one does not work yet, so growing and breaking it was skipped. */
  stopped: boolean
  ok: boolean
}

const ipOf = (d?: Device) => Object.values(d?.ifaces ?? {}).find((i) => i.ip)?.ip
const inside = (ip: IpAddr, block: IpAddr) => ip.mask >= block.mask && sameNet(ip.addr, block.addr, block.mask)
const cidr = (ip: IpAddr) => `${ipStr(netOf(ip.addr, ip.mask))}/${maskLen(ip.mask)}`
const names = (list: string[]) => list.join(', ')

export function parseBlock(s: string): IpAddr {
  const [a, l] = s.split('/')
  return { addr: parseIp(a)!, mask: lenMask(Number(l)) }
}

interface L3 {
  d: Device
  iface: string
  ip: IpAddr
}

/** Every address the player chose. Links to the provider use the provider's addresses, so they are left out. */
function ownAddresses(m: DesignMission, sb: Sandbox): L3[] {
  const all = sb.devices.flatMap((d) => Object.entries(d.ifaces).flatMap(([iface, i]) => (i.ip ? [{ d, iface, ip: i.ip }] : [])))
  const theirs = all.filter((x) => isLocked(m, x.d.id))
  return all.filter((x) => !isLocked(m, x.d.id) && !theirs.some((y) => sameNet(x.ip.addr, y.ip.addr, y.ip.mask)))
}

const where = (x: L3) => (x.d.kind === 'pc' ? x.d.name : `${x.d.name} ${prettyIf(x.iface, true)}`)

/** Usable addresses left for users once routers and switches in the subnet have theirs (at least the gateway). */
export function capacity(all: { d: Device; ip: IpAddr }[], subnet: IpAddr) {
  const infra = all.filter((x) => x.d.kind !== 'pc' && sameNet(x.ip.addr, subnet.addr, subnet.mask)).length
  return Math.max(0, 2 ** (32 - maskLen(subnet.mask)) - 2 - Math.max(1, infra))
}

export interface SegmentPlan {
  seg: Segment
  subnet?: IpAddr
  holds?: number
}

export function addressPlan(m: DesignMission, sb: Sandbox): SegmentPlan[] {
  const own = ownAddresses(m, sb)
  return m.segments.map((seg) => {
    const subnet = ipOf(dev(sb, seg.members[0]))
    return subnet ? { seg, subnet, holds: capacity(own, subnet) } : { seg }
  })
}

function planFindings(m: DesignMission, sb: Sandbox): Finding[] {
  const out: Finding[] = []
  const add = (label: string, problem: string | undefined, good?: string) => out.push({ group: 'plan', ok: !problem, label, detail: problem ?? good })
  const block = parseBlock(m.block)
  const own = ownAddresses(m, sb)

  for (const { seg, subnet, holds } of addressPlan(m, sb)) {
    const pcs = seg.members.map((n) => dev(sb, n)!)
    const bare = pcs.filter((p) => !ipOf(p))
    const stray = subnet && pcs.find((p) => ipOf(p) && cidr(ipOf(p)!) !== cidr(subnet))
    add(
      t('{segment}: room for {n} devices', { segment: seg.name, n: seg.hosts }),
      bare.length
        ? t('No address yet: {devices}.', { devices: names(bare.map((p) => p.name)) })
        : stray
          ? t('{a} and {b} are not in the same subnet.', { a: pcs[0].name, b: stray.name })
          : holds! < seg.hosts
            ? t('{subnet} leaves {holds} addresses for users. The plan needs {n}.', { subnet: cidr(subnet!), holds: holds!, n: seg.hosts })
            : undefined,
      subnet && t('{subnet} leaves {holds} addresses for users.', { subnet: cidr(subnet), holds: holds! }),
    )
  }

  const outside = own.find((x) => !inside(x.ip, block))
  add(
    t('Every address comes from {block}', { block: m.block }),
    outside && t('{where} uses {subnet}.', { where: where(outside), subnet: cidr(outside.ip) }),
  )

  // Two subnets that share addresses, or one subnet used in two places that cannot hear each other.
  let clash: string | undefined
  for (const [i, x] of own.entries())
    for (const y of own.slice(i + 1)) {
      if (clash || !sameNet(x.ip.addr, y.ip.addr, Math.min(x.ip.mask, y.ip.mask))) continue
      const p = { a: where(x), b: where(y) }
      if (x.ip.addr === y.ip.addr) clash = t('{a} and {b} have the same address.', p)
      else if (x.ip.mask !== y.ip.mask) clash = t('{a} ({x}) and {b} ({y}) overlap.', { ...p, x: cidr(x.ip), y: cidr(y.ip) })
      else if (l3Up(sb, x.d, x.iface) && l3Up(sb, y.d, y.iface)) {
        const heard = l2Reach(sb, x.d.id, x.iface)
        if (heard.length && !heard.some((e) => e.dev === y.d.id && e.iface === y.iface))
          clash = t('{a} and {b} use the same subnet but are not on the same network.', p)
      }
    }
  add(t('No subnet overlaps another or is used twice'), clash)

  if (m.segments.length > 1) {
    let mixed: string | undefined
    const owner = (pc: string) => m.segments.find((s) => s.members.includes(pc))
    for (const seg of m.segments)
      for (const pc of seg.members)
        for (const e of l2Reach(sb, pc, 'fastethernet0')) {
          const other = owner(e.dev)
          if (other && other !== seg) mixed ??= t('{a} hears the broadcasts of {b}.', { a: pc, b: e.dev })
        }
    add(t('Each group has its own broadcast domain'), mixed)
  }

  if (m.places) add(...placesRule(sb, m.places))
  return out
}

function placesRule(sb: Sandbox, { kind, groups }: NonNullable<DesignMission['places']>): [string, string | undefined] {
  const pairs = groups.flatMap((g, i) => groups.slice(i + 1).flatMap((h) => g.flatMap((a) => h.map((b) => [a, b] as const))))
  if (kind === 'floor') {
    const sw = (pc: string) => {
      const p = peerOf(sb, pc, 'fastethernet0')?.dev
      return p && kindOf(sb, p) === 'switch' ? p : undefined
    }
    const loose = groups.flat().find((pc) => !sw(pc))
    const shared = pairs.find(([a, b]) => sw(a) === sw(b))
    return [
      t('Every floor has its own switch'),
      loose
        ? t('{device} is not cabled to a switch.', { device: loose })
        : shared && t('{a} and {b} are on different floors but share a switch.', { a: shared[0], b: shared[1] }),
    ]
  }
  // Without the leased lines, no two towns may still be connected.
  const lan = sb.links.filter((l) => !isLine(sb, l))
  const zone = (from: string) => {
    const seen = new Set([from])
    for (const id of seen) for (const l of lan) (l.a.dev === id || l.b.dev === id) && seen.add(l.a.dev).add(l.b.dev)
    return seen
  }
  const joined = pairs.find(([a, b]) => zone(a).has(b))
  return [
    t('Towns are only joined by leased lines, router to router'),
    joined && t('A plain cable joins {a} and {b}, which are in different towns.', { a: joined[0], b: joined[1] }),
  ]
}

const WHY: Record<WalkFail, () => string> = {
  unreachable: () => t('no route to that address'),
  timeout: () => t('the next hop does not answer'),
  nogw: () => t('no usable default gateway'),
  noip: () => t('no address'),
  loop: () => t('routing loop'),
}

/** Undefined when the ping works; otherwise where it stops and why. */
function broken(sb: Sandbox, from: string, to: string): { why: string; path: string[] } | undefined {
  const dst = ipOf(dev(sb, to))
  if (!dst) return { why: t('{device} has no address.', { device: to }), path: [] }
  const r = ping(sb, from, dst.addr)
  if (r.ok && r.at === to) return
  if (r.ok) return { why: t('Another device answers for the address of {device}.', { device: to }), path: r.path }
  const name = dev(sb, r.at!)!.name
  const there = walk(sb, from, dst.addr)
  if (!there.ok) return { why: t('Stops at {device}: {why}.', { device: name, why: WHY[there.fail!]() }), path: r.path }
  const back = walk(sb, there.at, ipOf(dev(sb, from))!.addr)
  return { why: t('It arrives, but the reply stops at {device}: {why}.', { device: name, why: WHY[back.fail ?? 'timeout']() }), path: r.path }
}

function flowFinding(sb: Sandbox, group: Group, from: string, to: string): Finding {
  const b = broken(sb, from, to)
  return { group, ok: !b, label: t('{a} reaches {b}', { a: from, b: dev(sb, to)!.name }), detail: b?.why, path: b?.path }
}

/** The flows of a mission on this network, management included: [from id, to id]. */
function allFlows(m: DesignMission, sb: Sandbox): [string, string][] {
  const switches = m.manageFrom ? sb.devices.filter((d) => d.kind === 'switch' && !isFixed(m, d.id)) : []
  return [...m.flows, ...switches.map((s): [string, string] => [m.manageFrom!, s.id])]
}

function dayFindings(m: DesignMission, sb: Sandbox): Finding[] {
  const out = allFlows(m, sb).map(([a, b]) => flowFinding(sb, 'day', a, b))
  if (m.avoid) {
    const { from, to, device } = m.avoid
    const dst = ipOf(dev(sb, to))
    const w = dst && walk(sb, from, dst.addr)
    const used = !!w && w.path.includes(device)
    out.push({
      group: 'day',
      ok: !!w?.ok && !used,
      label: t('{device} stays idle while the main line is up', { device }),
      detail: used ? t('{a} already goes out through {device}.', { a: from, device }) : undefined,
      path: used ? w!.path : undefined,
    })
  }
  return out
}

/** Plug one more PC in next to an existing one: same switch, same port settings, next free address. */
export function hire(sb0: Sandbox, pcId: string, name: string): Sandbox | string {
  const sb = structuredClone(sb0)
  const pc = dev(sb, pcId)!
  const peer = peerOf(sb, pcId, 'fastethernet0')
  const sw = peer && dev(sb, peer.dev)!
  if (sw?.kind !== 'switch') return t('{device} is not cabled to a switch, so nobody else can plug in there.', { device: pc.name })
  const port = freePort(sb, sw)
  if (!port) return t('{device} has no free port left.', { device: sw.name })
  const ip = ipOf(pc)!
  const taken = new Set(sb.devices.flatMap((d) => Object.values(d.ifaces).map((i) => i.ip?.addr)))
  let addr = ((ip.addr | ~ip.mask) >>> 0) - 1
  while (taken.has(addr)) addr--
  if (addr <= netOf(ip.addr, ip.mask)) return t('{subnet} has no free address left.', { subnet: cidr(ip) })
  const d = newDevice(sb, 'pc', Math.min(94, pc.x + 7), Math.max(6, pc.y - 7))
  sb.devices.push({ ...d, id: name, name, gateway: pc.gateway, ifaces: { fastethernet0: { shutdown: false, ip: { addr, mask: ip.mask } } } })
  sb.links.push({ a: { dev: name, port: 'fastethernet0' }, b: { dev: sw.id, port } })
  sw.ifaces[port] = { ...sw.ifaces[peer!.port] }
  return sb
}

function growthFindings(m: DesignMission, sb: Sandbox): Finding[] {
  return m.segments.map((seg) => {
    const label = t('{segment}: one more device next to {devices}', { segment: seg.name, devices: names(seg.members) })
    let grown = sb
    for (const [i, pc] of seg.members.entries()) {
      const next = hire(grown, pc, `NEW${i + 1}`)
      if (typeof next === 'string') return { group: 'growth', ok: false, label, detail: next }
      grown = next
    }
    for (const [i, pc] of seg.members.entries())
      for (const [a, b] of m.flows) {
        if (a !== pc && b !== pc) continue
        const from = `NEW${i + 1}`
        const to = a === pc ? b : a
        const bad = broken(grown, from, to)
        if (bad) return { group: 'growth', ok: false, label, detail: `${from} → ${to}. ${bad.why}`, sb: grown, path: bad.path }
      }
    return { group: 'growth', ok: true, label, sb: grown }
  })
}

export type Break = { cut: Link } | { kill: string }

export function breakIt(sb: Sandbox, b: Break): Sandbox {
  return 'kill' in b ? removeDevice(sb, b.kill) : { ...sb, links: sb.links.filter((l) => l !== b.cut) }
}

/** The router that serves a PC: whoever owns its default gateway. */
function gatewayOf(sb: Sandbox, pc: string) {
  const gw = dev(sb, pc)?.gateway
  return sb.devices.find((d) => d.kind === 'router' && Object.values(d.ifaces).some((i) => i.ip && i.ip.addr === gw))?.id
}

/** Flows a failure takes down. People behind a dead gateway are down whatever you design, so they do not count. */
function lost(m: DesignMission, sb: Sandbox, b: Break, all = false) {
  const after = breakIt(sb, b)
  const out: { from: string; to: string; why: string; path: string[] }[] = []
  for (const [from, to] of allFlows(m, sb)) {
    if ('kill' in b && (to === b.kill || (!all && [from, to].some((x) => gatewayOf(sb, x) === b.kill)))) continue
    const bad = broken(after, from, to)
    if (bad) out.push({ from, to, ...bad })
  }
  return { after, out }
}

export const breakName = (sb: Sandbox, b: Break) =>
  'kill' in b ? dev(sb, b.kill)!.name : `${dev(sb, b.cut.a.dev)!.name} – ${dev(sb, b.cut.b.dev)!.name}`

export function failures(m: DesignMission, sb: Sandbox): Break[] {
  const out: Break[] = []
  for (const l of sb.links) {
    if (linkFixed(m, l)) continue
    if (m.survive.cut === 'line' && isLine(sb, l)) out.push({ cut: l })
    if (m.survive.cut === 'switch' && kindOf(sb, l.a.dev) === 'switch' && kindOf(sb, l.b.dev) === 'switch') out.push({ cut: l })
  }
  if (m.survive.kill) for (const d of sb.devices) if (d.kind === m.survive.kill && !isFixed(m, d.id)) out.push({ kill: d.id })
  return out
}

function failureFindings(m: DesignMission, sb: Sandbox): Finding[] {
  return failures(m, sb).map((b) => {
    const { after, out } = lost(m, sb, b)
    const first = out[0]
    return {
      group: 'failure',
      ok: !first,
      label: 'kill' in b ? t('{device} loses power', { device: breakName(sb, b) }) : t('Cable cut: {cable}', { cable: breakName(sb, b) }),
      detail: first && `${tn(out.length, '{n} connection lost.', '{n} connections lost.')} ${first.from} → ${dev(sb, first.to)!.name}: ${first.why}`,
      sb: after,
      path: first?.path,
      dead: b,
    }
  })
}

export function stressTest(m: DesignMission, sb: Sandbox): Report {
  const spent = cost(m, sb)
  const findings: Finding[] = [{ group: 'cost', ok: spent <= m.budget, label: t('{spent} of {budget} credits spent', { spent, budget: m.budget }) }]
  findings.push(...planFindings(m, sb))
  const day = dayFindings(m, sb)
  findings.push(...day)
  const stopped = day.some((f) => !f.ok)
  if (!stopped) findings.push(...growthFindings(m, sb), ...failureFindings(m, sb))
  return { findings, stopped, ok: !stopped && findings.every((f) => f.ok) }
}

/** What still takes people offline in a design that passed: every cable or device whose loss breaks something. */
export function weakPoints(m: DesignMission, sb: Sandbox): { name: string; lost: number }[] {
  const pcEdge = (l: Link) => kindOf(sb, l.a.dev) === 'pc' || kindOf(sb, l.b.dev) === 'pc'
  const all: Break[] = [
    ...sb.devices.filter((d) => !isFixed(m, d.id)).map((d) => ({ kill: d.id })),
    ...sb.links.filter((l) => !linkFixed(m, l) && !pcEdge(l)).map((l) => ({ cut: l })),
  ]
  return all
    .map((b) => ({ name: breakName(sb, b), lost: lost(m, sb, b, true).out.length }))
    .filter((x) => x.lost > 0)
    .sort((a, b) => b.lost - a.lost)
}

/** One star for holding, one for a lean bill, one for planning before testing. */
export const LEAN_TESTS = 2
export const starsFor = (m: DesignMission, spent: number, tests: number) => 1 + (spent <= m.par ? 1 : 0) + (tests <= LEAN_TESTS ? 1 : 0)

/** First win: the mission's XP, +10 per extra star, -5 per hint. Replays: 10. */
export const designXp = (m: DesignMission, first: boolean, stars: number, hints: number) => (first ? m.xp + (stars - 1) * 10 - hints * 5 : 10)

// ---------- Drafts ----------
// Kept on this device only, like the Free Build canvas, so a design can be left and picked up later.

export interface Draft {
  sb: Sandbox
  tests: number
  hints: number
  held?: number // stress tests it took to hold the first time, so polishing afterwards does not cost a star
}

const KEY = 'neon-grid-designs-v1'

function readDrafts(): Record<string, Draft> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

export function loadDraft(m: DesignMission): Draft | undefined {
  const d = readDrafts()[m.id]
  const ok = Array.isArray(d?.sb?.devices) && Array.isArray(d.sb.links) && m.devices.every((x) => dev(d.sb, x.name))
  return ok ? d : undefined
}

/** Save a draft, or drop it (null). Without a mission, drops them all. */
export function saveDraft(id?: string, draft: Draft | null = null) {
  const { [id ?? '']: _, ...rest } = readDrafts()
  try {
    localStorage.setItem(KEY, JSON.stringify(!id ? {} : draft ? { ...rest, [id]: draft } : rest))
  } catch {
    /* ignore: the draft will not survive a reload */
  }
}

