import { norm } from '../cli'
import { canonIfaces } from '../labsim'
import {
  PORTS,
  type Device,
  type Iface,
  type Kind,
  type Sandbox,
  ipStr,
  isMask,
  lenMask,
  maskLen,
  netOf,
  parentPort,
  parseIp,
  peerOf,
  prettyIf,
  sameNet,
} from './model'
import { computeOspf, dev, l3Up, physUp, ping, routeTable, walk } from './net'

// Free-build sandbox: an IOS-style command line that really parses what you type.
// Keywords may be shortened like on a real router; values are checked; errors look like IOS.

export type Mode = { m: 'exec' } | { m: 'config' } | { m: 'if'; name: string } | { m: 'router'; pid: number } | { m: 'vlan'; id: number }

export type Tone = 'dim' | 'err' | 'ok' | 'log'
export interface Line {
  text: string
  tone?: Tone
}
export interface CliResult {
  sb: Sandbox
  mode: Mode
  out: Line[]
  anim?: { path: string[]; ok: boolean } // packet path to animate, for ping and traceroute
}

export function promptOf(d: Device, mode: Mode) {
  if (d.kind === 'pc') return `${d.name}>`
  switch (mode.m) {
    case 'exec':
      return `${d.name}#`
    case 'config':
      return `${d.name}(config)#`
    case 'if':
      return `${d.name}(config-${mode.name.includes('.') ? 'subif' : 'if'})#`
    case 'router':
      return `${d.name}(config-router)#`
    case 'vlan':
      return `${d.name}(config-vlan)#`
  }
}

// ---------- Pattern matching ----------
type Arg = string | number | number[]
type Ctx = {
  sb: Sandbox
  d: Device
  mode: Mode
  out: Line[]
  anim?: CliResult['anim']
}
interface Cmd {
  pat: string
  modes: Mode['m'][]
  kinds: Kind[]
  run: (c: Ctx, a: Arg[]) => Mode | void
  help?: string
}

const R: Kind[] = ['router']
const S: Kind[] = ['switch']
const RS: Kind[] = ['router', 'switch']

function parseList(t: string): number[] | null {
  if (!/^[\d,-]+$/.test(t)) return null
  const out: number[] = []
  for (const part of t.split(',')) {
    const [a, b] = part.split('-').map(Number)
    if (!a || a > 4094 || (b !== undefined && (!b || b < a || b > 4094))) return null
    for (let v = a; v <= (b ?? a); v++) out.push(v)
  }
  return out
}

/** Match typed tokens against one pattern. Returns the arguments, 'incomplete', or null. */
function matchPat(toks: string[], pat: string, d: Device): Arg[] | 'incomplete' | null {
  const p = pat.split(' ')
  const args: Arg[] = []
  let i = 0
  for (let k = 0; k < p.length; k++) {
    const want = p[k]
    const optional = want.startsWith('[')
    const slot = optional ? want.slice(1, -1) : want
    const t = toks[i]
    if (t === undefined) return optional ? args : 'incomplete'
    if (slot === '<rest>') {
      args.push(toks.slice(i).join(' '))
      return args
    }
    if (!slot.startsWith('<')) {
      if (!slot.startsWith(t) || (k === 0 && t.length < 2 && t !== slot)) return null
    } else if (slot === '<ip>' || slot === '<wild>') {
      const v = parseIp(t)
      if (v === null) return null
      args.push(v)
    } else if (slot === '<mask>') {
      const v = parseIp(t)
      if (v === null || !isMask(v)) return null
      args.push(v)
    } else if (slot === '<n>') {
      if (!/^\d+$/.test(t)) return null
      args.push(Number(t))
    } else if (slot === '<list>') {
      const v = parseList(t)
      if (!v) return null
      args.push(v)
    } else if (slot === '<if>') {
      if (!ifaceOk(d, t)) return null
      args.push(t)
    } else args.push(t) // <word>
    i++
  }
  return i === toks.length ? args : null
}

function ifaceOk(d: Device, name: string) {
  if (d.ifaces[name]) return true
  if (d.kind === 'router') {
    const m = name.match(/^(gigabitethernet0\/[0-3])\.(\d+)$/)
    return !!m && Number(m[2]) > 0 && Number(m[2]) < 4095
  }
  if (d.kind === 'switch') {
    const m = name.match(/^vlan(\d+)$/)
    return !!m && Number(m[1]) > 0 && Number(m[1]) < 4095
  }
  return false
}

const say = (c: Ctx, text: string, tone?: Tone): void => void c.out.push({ text, tone })
const iface = (c: Ctx): Iface => c.d.ifaces[(c.mode as { name: string }).name]

// ---------- Commands ----------
const CMDS: Cmd[] = [
  // exec
  {
    pat: 'configure terminal',
    modes: ['exec'],
    kinds: RS,
    run: (c) => (say(c, 'Enter configuration commands, one per line.  End with CNTL/Z.', 'dim'), { m: 'config' }),
  },
  { pat: 'enable', modes: ['exec'], kinds: RS, run: () => {} },
  {
    pat: 'show running-config',
    modes: ['exec'],
    kinds: RS,
    run: (c) => say(c, runningConfig(c.d)),
  },
  {
    pat: 'show ip interface brief',
    modes: ['exec'],
    kinds: RS,
    run: (c) => say(c, ipBrief(c.sb, c.d)),
  },
  {
    pat: 'show ip route',
    modes: ['exec'],
    kinds: R,
    run: (c) => say(c, showRoute(c.sb, c.d)),
  },
  {
    pat: 'show ip ospf neighbor',
    modes: ['exec'],
    kinds: R,
    run: (c) => say(c, showOspfNbr(c.sb, c.d)),
  },
  {
    pat: 'show vlan brief',
    modes: ['exec'],
    kinds: S,
    run: (c) => say(c, showVlan(c.d)),
  },
  {
    pat: 'show interfaces trunk',
    modes: ['exec'],
    kinds: S,
    run: (c) => say(c, showTrunk(c.sb, c.d)),
  },
  {
    pat: 'show cdp neighbors',
    modes: ['exec'],
    kinds: RS,
    run: (c) => say(c, showCdp(c.sb, c.d)),
  },
  {
    pat: 'ping <ip>',
    modes: ['exec'],
    kinds: RS,
    run: (c, [ip]) => iosPing(c, ip as number),
  },
  {
    pat: 'traceroute <ip>',
    modes: ['exec'],
    kinds: RS,
    run: (c, [ip]) => iosTrace(c, ip as number),
  },
  // global config
  {
    pat: 'hostname <word>',
    modes: ['config'],
    kinds: RS,
    run: (c, [n]) => {
      const name = String(n).toUpperCase().slice(0, 12)
      if (c.sb.devices.some((x) => x !== c.d && x.name === name)) return say(c, `% ${name} is already used by another device here.`, 'err')
      c.d.name = name
    },
  },
  {
    pat: 'interface <if>',
    modes: ['config', 'if', 'router', 'vlan'],
    kinds: RS,
    run: (c, [n]) => {
      const name = n as string
      if (!c.d.ifaces[name]) c.d.ifaces[name] = { shutdown: false }
      return { m: 'if', name }
    },
  },
  {
    pat: 'ip route <ip> <mask> <ip> [<n>]',
    modes: ['config'],
    kinds: R,
    run: (c, [net, mask, nh, ad]) => {
      if (netOf(net as number, mask as number) !== net) return say(c, '%Inconsistent address and mask', 'err')
      if (ad !== undefined && ((ad as number) < 1 || (ad as number) > 255)) return say(c, '% Invalid input: distance must be 1-255', 'err')
      if (nh === 0) return say(c, '%Invalid next hop address', 'err')
      if (Object.values(c.d.ifaces).some((i) => i.ip?.addr === nh)) return say(c, "%Invalid next hop address (it's this router)", 'err')
      c.d.routes = c.d.routes.filter((r) => !(r.net === net && r.mask === mask && r.nh === nh))
      c.d.routes.push({
        net: net as number,
        mask: mask as number,
        nh: nh as number,
        ad: (ad as number) ?? 1,
      })
    },
  },
  {
    pat: 'no ip route <ip> <mask> <ip> [<n>]',
    modes: ['config'],
    kinds: R,
    run: (c, [net, mask, nh]) => {
      c.d.routes = c.d.routes.filter((r) => !(r.net === net && r.mask === mask && r.nh === nh))
    },
  },
  {
    pat: 'router ospf <n>',
    modes: ['config', 'router'],
    kinds: R,
    run: (c, [pid]) => {
      if (!c.d.ospf) c.d.ospf = { pid: pid as number, networks: [], passive: [] }
      else if (c.d.ospf.pid !== pid) return say(c, `% This sandbox runs one OSPF process per router (process ${c.d.ospf.pid} exists).`, 'err')
      return { m: 'router', pid: pid as number }
    },
  },
  {
    pat: 'no router ospf <n>',
    modes: ['config'],
    kinds: R,
    run: (c) => void (c.d.ospf = undefined),
  },
  {
    pat: 'vlan <n>',
    modes: ['config', 'vlan'],
    kinds: S,
    run: (c, [v]) => {
      const id = v as number
      if (id < 1 || id > 4094) return say(c, '% Bad VLAN list - VLAN IDs are 1-4094', 'err')
      if (!(id in c.d.vlans)) c.d.vlans[id] = `VLAN${String(id).padStart(4, '0')}`
      return { m: 'vlan', id }
    },
  },
  {
    pat: 'no vlan <n>',
    modes: ['config'],
    kinds: S,
    run: (c, [v]) => {
      if (v === 1) return say(c, '%Default VLAN 1 may not be deleted.', 'err')
      delete c.d.vlans[v as number]
    },
  },
  {
    pat: 'ip default-gateway <ip>',
    modes: ['config'],
    kinds: S,
    run: (c, [g]) => void (c.d.gateway = g as number),
  },
  {
    pat: 'no ip default-gateway [<ip>]',
    modes: ['config'],
    kinds: S,
    run: (c) => void delete c.d.gateway,
  },
  // vlan mode
  {
    pat: 'name <word>',
    modes: ['vlan'],
    kinds: S,
    run: (c, [n]) => void (c.d.vlans[(c.mode as { id: number }).id] = String(n).toUpperCase().slice(0, 32)),
  },
  {
    pat: 'no name',
    modes: ['vlan'],
    kinds: S,
    run: (c) => {
      const id = (c.mode as { id: number }).id
      c.d.vlans[id] = id === 1 ? 'default' : `VLAN${String(id).padStart(4, '0')}`
    },
  },
  // interface mode
  { pat: 'shutdown', modes: ['if'], kinds: RS, run: (c) => ifState(c, true) },
  {
    pat: 'no shutdown',
    modes: ['if'],
    kinds: RS,
    run: (c) => ifState(c, false),
  },
  { pat: 'description <rest>', modes: ['if'], kinds: RS, run: () => {} },
  {
    pat: 'ip address <ip> <mask>',
    modes: ['if'],
    kinds: RS,
    run: (c, [ip, mask]) => setIp(c, ip as number, mask as number),
  },
  {
    pat: 'no ip address',
    modes: ['if'],
    kinds: RS,
    run: (c) => void (iface(c).ip = undefined),
  },
  {
    pat: 'switchport mode access',
    modes: ['if'],
    kinds: S,
    run: (c) => l2(c, (i) => (i.mode = 'access')),
  },
  {
    pat: 'switchport mode trunk',
    modes: ['if'],
    kinds: S,
    run: (c) => l2(c, (i) => (i.mode = 'trunk')),
  },
  {
    pat: 'switchport trunk encapsulation dot1q',
    modes: ['if'],
    kinds: S,
    run: () => {},
  },
  {
    pat: 'switchport access vlan <n>',
    modes: ['if'],
    kinds: S,
    run: (c, [v]) =>
      l2(c, (i) => {
        const id = v as number
        if (id < 1 || id > 4094) return say(c, '% Bad VLAN list', 'err')
        if (!(id in c.d.vlans)) {
          c.d.vlans[id] = `VLAN${String(id).padStart(4, '0')}`
          say(c, `% Access VLAN does not exist. Creating vlan ${id}`, 'dim')
        }
        i.accessVlan = id
      }),
  },
  {
    pat: 'switchport trunk allowed vlan all',
    modes: ['if'],
    kinds: S,
    run: (c) => l2(c, (i) => (i.allowed = 'all')),
  },
  {
    pat: 'switchport trunk allowed vlan add <list>',
    modes: ['if'],
    kinds: S,
    run: (c, [l]) =>
      l2(c, (i) => (i.allowed = i.allowed === 'all' || !i.allowed ? 'all' : [...new Set([...i.allowed, ...(l as number[])])].sort((a, b) => a - b))),
  },
  {
    pat: 'switchport trunk allowed vlan remove <list>',
    modes: ['if'],
    kinds: S,
    run: (c, [l]) =>
      l2(c, (i) => {
        const base = i.allowed === 'all' || !i.allowed ? Array.from({ length: 4094 }, (_, k) => k + 1) : i.allowed
        i.allowed = base.filter((v) => !(l as number[]).includes(v))
      }),
  },
  {
    pat: 'switchport trunk allowed vlan <list>',
    modes: ['if'],
    kinds: S,
    run: (c, [l]) => l2(c, (i) => (i.allowed = l as number[])),
  },
  {
    pat: 'switchport trunk native vlan <n>',
    modes: ['if'],
    kinds: S,
    run: (c, [v]) => l2(c, (i) => (i.native = v as number)),
  },
  // "no" forms put the port setting back to its default
  {
    pat: 'no switchport mode access',
    modes: ['if'],
    kinds: S,
    run: (c) => l2(c, (i) => (i.mode = 'access')),
  },
  {
    pat: 'no switchport mode trunk',
    modes: ['if'],
    kinds: S,
    run: (c) => l2(c, (i) => (i.mode = 'access')),
  },
  {
    pat: 'no switchport access vlan [<n>]',
    modes: ['if'],
    kinds: S,
    run: (c) => l2(c, (i) => (i.accessVlan = 1)),
  },
  {
    pat: 'no switchport trunk allowed vlan [<list>]',
    modes: ['if'],
    kinds: S,
    run: (c) => l2(c, (i) => (i.allowed = 'all')),
  },
  {
    pat: 'no switchport trunk native vlan [<n>]',
    modes: ['if'],
    kinds: S,
    run: (c) => l2(c, (i) => (i.native = 1)),
  },
  {
    pat: 'encapsulation dot1q <n>',
    modes: ['if'],
    kinds: R,
    run: (c, [v]) => {
      const name = (c.mode as { name: string }).name
      if (!name.includes('.'))
        return say(c, '% Configuring encapsulation on a main interface is not supported here. Use a subinterface, e.g. interface g0/0.10', 'err')
      iface(c).encap = v as number
      delete iface(c).encapNative
    },
  },
  {
    pat: 'encapsulation dot1q <n> native',
    modes: ['if'],
    kinds: R,
    run: (c, [v]) => {
      const name = (c.mode as { name: string }).name
      if (!name.includes('.'))
        return say(c, '% Configuring encapsulation on a main interface is not supported here. Use a subinterface, e.g. interface g0/0.10', 'err')
      const other = Object.entries(c.d.ifaces).find(([n, i]) => n !== name && n.startsWith(`${parentPort(name)}.`) && i.encapNative)
      if (other) return say(c, `% Native VLAN is already set on ${prettyIf(other[0])}`, 'err')
      iface(c).encap = v as number
      iface(c).encapNative = true
    },
  },
  {
    pat: 'no encapsulation dot1q [<n>]',
    modes: ['if'],
    kinds: R,
    run: (c) => {
      delete iface(c).encap
      delete iface(c).encapNative
    },
  },
  {
    pat: 'no encapsulation dot1q <n> native',
    modes: ['if'],
    kinds: R,
    run: (c) => void delete iface(c).encapNative,
  },
  {
    pat: 'ip ospf <n> area <n>',
    modes: ['if'],
    kinds: R,
    run: (c, [pid, area]) => {
      if (!c.d.ospf) c.d.ospf = { pid: pid as number, networks: [], passive: [] }
      iface(c).ospf = { pid: pid as number, area: area as number }
    },
  },
  {
    pat: 'no ip ospf <n> area [<n>]',
    modes: ['if'],
    kinds: R,
    run: (c) => void delete iface(c).ospf,
  },
  // router ospf mode
  {
    pat: 'network <ip> <wild> area <n>',
    modes: ['router'],
    kinds: R,
    run: (c, [addr, wild, area]) => {
      const o = c.d.ospf!
      o.networks = o.networks.filter((n) => !(n.addr === addr && n.wild === wild))
      o.networks.push({
        addr: addr as number,
        wild: wild as number,
        area: area as number,
      })
    },
  },
  {
    pat: 'no network <ip> <wild> area <n>',
    modes: ['router'],
    kinds: R,
    run: (c, [addr, wild]) => void (c.d.ospf!.networks = c.d.ospf!.networks.filter((n) => !(n.addr === addr && n.wild === wild))),
  },
  {
    pat: 'passive-interface <if>',
    modes: ['router'],
    kinds: R,
    run: (c, [n]) => void (c.d.ospf!.passive = [...new Set([...c.d.ospf!.passive, n as string])]),
  },
  {
    pat: 'no passive-interface <if>',
    modes: ['router'],
    kinds: R,
    run: (c, [n]) => void (c.d.ospf!.passive = c.d.ospf!.passive.filter((p) => p !== n)),
  },
  {
    pat: 'router-id <ip>',
    modes: ['router'],
    kinds: R,
    run: (c, [ip]) => void (c.d.ospf!.rid = ip as number),
  },
  {
    pat: 'no router-id',
    modes: ['router'],
    kinds: R,
    run: (c) => void delete c.d.ospf!.rid,
  },
]

function ifState(c: Ctx, shut: boolean) {
  const name = (c.mode as { name: string }).name
  const i = iface(c)
  if (i.shutdown === shut) return
  i.shutdown = shut
  const pretty = prettyIf(name)
  if (shut) say(c, `%LINK-5-CHANGED: Interface ${pretty}, changed state to administratively down`, 'log')
  else if (name.includes('.') || name.startsWith('vlan') || physUp(c.sb, c.d, parentPort(name))) {
    if (!name.includes('.') && !name.startsWith('vlan')) say(c, `%LINK-3-UPDOWN: Interface ${pretty}, changed state to up`, 'log')
    if (l3Up(c.sb, c.d, name)) say(c, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${pretty}, changed state to up`, 'log')
  }
}

function l2(c: Ctx, f: (i: Iface) => void) {
  const name = (c.mode as { name: string }).name
  if (name.startsWith('vlan')) return say(c, '% Invalid input detected: an SVI is a Layer 3 interface.', 'err')
  f(iface(c))
}

function setIp(c: Ctx, ip: number, mask: number) {
  const name = (c.mode as { name: string }).name
  if (c.d.kind === 'switch' && !name.startsWith('vlan'))
    return say(c, '% IP addresses go on an SVI here (interface vlan 1). Switch ports are Layer 2.', 'err')
  const len = maskLen(mask)
  if (len < 31 && (netOf(ip, mask) === ip || (ip | ~mask) >>> 0 === ip)) return say(c, `Bad mask /${len} for address ${ipStr(ip)}`, 'err')
  for (const [other, i] of Object.entries(c.d.ifaces))
    if (other !== name && i.ip && (sameNet(ip, i.ip.addr, i.ip.mask) || sameNet(ip, i.ip.addr, mask)))
      return say(c, `% ${ipStr(netOf(ip, mask))} overlaps with ${prettyIf(other)}`, 'err')
  iface(c).ip = { addr: ip, mask }
}

// ---------- Show output ----------
const col = (s: string, n: number) => s.padEnd(n)

function sortIfaces(names: string[]) {
  return [...names].sort((a, b) => {
    const k = (s: string) => (s.startsWith('vlan') ? 2 : s.startsWith('fast') ? 0 : 1)
    return k(a) - k(b) || a.localeCompare(b, undefined, { numeric: true })
  })
}

export function ipBrief(sb: Sandbox, d: Device) {
  const rows = sortIfaces(Object.keys(d.ifaces)).map((n) => {
    const i = d.ifaces[n]
    const status = i.shutdown
      ? 'administratively down'
      : (n.startsWith('vlan') || n.includes('.') ? l3Up(sb, d, n) : physUp(sb, d, n))
        ? 'up'
        : 'down'
    const proto = !i.shutdown && (d.kind === 'switch' && !n.startsWith('vlan') ? physUp(sb, d, n) : l3Up(sb, d, n)) ? 'up' : 'down'
    return `${col(prettyIf(n), 23)}${col(i.ip ? ipStr(i.ip.addr) : 'unassigned', 16)}${col(i.ip ? 'YES' : 'YES', 4)}${col(i.ip ? 'manual' : 'unset', 7)}${col(status, 22)}${proto}`
  })
  return ['Interface              IP-Address      OK? Method Status                Protocol', ...rows].join('\n')
}

export function showRoute(sb: Sandbox, d: Device) {
  const t = routeTable(sb, d).sort((a, b) => a.net - b.net || a.mask - b.mask)
  const def = t.find((r) => r.mask === 0 && r.net === 0)
  const lines = t.map((r) => {
    const pfx = `${ipStr(r.net)}/${maskLen(r.mask)}`
    const code = r.type + (r === def ? '*' : ' ')
    if (r.type === 'C' || r.type === 'L') return `${col(code, 9)}${pfx} is directly connected, ${prettyIf(r.iface)}`
    if (r.type === 'S') return `${col(code, 9)}${pfx} [${r.ad}/0] via ${ipStr(r.nh!)}`
    return `${col(code, 9)}${pfx} [110/${r.metric}] via ${ipStr(r.nh!)}, 00:00:12, ${prettyIf(r.iface)}`
  })
  return [
    'Codes: L - local, C - connected, S - static, O - OSPF, * - candidate default',
    '',
    def ? `Gateway of last resort is ${ipStr(def.nh ?? 0)} to network 0.0.0.0` : 'Gateway of last resort is not set',
    '',
    ...(lines.length ? lines : ['(no routes: bring an interface up with an IP address)']),
  ].join('\n')
}

/** OSPF router ID: the highest IP on the router (no loopbacks in the sandbox). */
/** OSPF router ID: the configured one, else the highest interface address. */
const rid = (d: Device) => ipStr(d.ospf?.rid ?? Math.max(0, ...Object.values(d.ifaces).map((i) => i.ip?.addr ?? 0)))

const ridNum = (sb: Sandbox, id: string) => parseIp(rid(dev(sb, id)!)) ?? 0

export function showOspfNbr(sb: Sandbox, d: Device) {
  const n = computeOspf(sb).neighbors.get(d.id) ?? []
  if (!d.ospf) return '% OSPF is not running on this router. Start it with: router ospf 1'
  return [
    'Neighbor ID     Pri   State           Dead Time   Address         Interface',
    ...n.map((x) => {
      // DR/BDR election on the segment: highest router ID wins (all priorities are 1).
      const seg = [d.id, ...n.filter((y) => y.iface === x.iface).map((y) => y.rid)].sort((a, b) => ridNum(sb, b) - ridNum(sb, a))
      const role = seg[0] === x.rid ? 'DR' : seg[1] === x.rid ? 'BDR' : 'DROTHER'
      return `${col(rid(dev(sb, x.rid)!), 16)}  1   ${col(`FULL/${role}`, 16)}00:00:3${(x.addr % 9) + 1}    ${col(ipStr(x.addr), 16)}${prettyIf(x.iface)}`
    }),
  ].join('\n')
}

export function showVlan(d: Device) {
  const head = [
    'VLAN Name                             Status    Ports',
    '---- -------------------------------- --------- -------------------------------',
  ]
  const rows = Object.keys(d.vlans)
    .map(Number)
    .sort((a, b) => a - b)
    .map((v) => {
      const ports = PORTS.switch.filter((p) => d.ifaces[p].mode !== 'trunk' && d.ifaces[p].accessVlan === v).map((p) => prettyIf(p, true))
      return `${col(String(v), 5)}${col(d.vlans[v], 33)}active    ${ports.join(', ')}`
    })
  return [...head, ...rows].join('\n')
}

const fmtList = (l: number[]) => {
  const out: string[] = []
  for (let i = 0; i < l.length; i++) {
    let j = i
    while (j + 1 < l.length && l[j + 1] === l[j] + 1) j++
    out.push(j > i ? `${l[i]}-${l[j]}` : `${l[i]}`)
    i = j
  }
  return out.join(',') || 'none'
}

export function showTrunk(sb: Sandbox, d: Device) {
  const trunks = PORTS.switch.filter((p) => d.ifaces[p].mode === 'trunk' && physUp(sb, d, p))
  if (!trunks.length) return '(no trunking ports: set one with switchport mode trunk on a cabled port)'
  const allowed = (p: string) => {
    const a = d.ifaces[p].allowed
    return a === 'all' || !a ? '1-4094' : fmtList(a)
  }
  const active = (p: string) => {
    const a = d.ifaces[p].allowed
    return fmtList(
      Object.keys(d.vlans)
        .map(Number)
        .filter((v) => a === 'all' || !a || a.includes(v))
        .sort((x, y) => x - y),
    )
  }
  return [
    'Port        Mode             Encapsulation  Status        Native vlan',
    ...trunks.map((p) => `${col(prettyIf(p, true), 12)}on               802.1q         trunking      ${d.ifaces[p].native ?? 1}`),
    '',
    'Port        Vlans allowed on trunk',
    ...trunks.map((p) => `${col(prettyIf(p, true), 12)}${allowed(p)}`),
    '',
    'Port        Vlans allowed and active in management domain',
    ...trunks.map((p) => `${col(prettyIf(p, true), 12)}${active(p)}`),
  ].join('\n')
}

export function showCdp(sb: Sandbox, d: Device) {
  const rows: string[] = []
  for (const p of PORTS[d.kind]) {
    const peer = peerOf(sb, d.id, p)
    if (!peer || !physUp(sb, d, p)) continue
    const pd = dev(sb, peer.dev)!
    if (pd.kind === 'pc') continue // PCs do not speak CDP
    const cap = pd.kind === 'router' ? 'R B' : 'S I'
    const plat = pd.kind === 'router' ? 'ISR4331' : 'C2960'
    rows.push(`${col(pd.name, 17)}${col(prettyIf(p, true), 18)}${col('163', 11)}${col(cap, 12)}${col(plat, 10)}${prettyIf(peer.port, true)}`)
  }
  return [
    'Capability Codes: R - Router, S - Switch, B - Source Route Bridge, I - IGMP',
    '',
    'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID',
    ...rows,
  ].join('\n')
}

export function runningConfig(d: Device) {
  const L: string[] = ['Building configuration...', '', '!', `hostname ${d.name}`, '!']
  if (d.kind === 'switch')
    for (const v of Object.keys(d.vlans)
      .map(Number)
      .filter((v) => v !== 1)
      .sort((a, b) => a - b))
      L.push(`vlan ${v}`, ` name ${d.vlans[v]}`, '!')
  for (const n of sortIfaces(Object.keys(d.ifaces))) {
    const i = d.ifaces[n]
    L.push(`interface ${prettyIf(n)}`)
    if (d.kind === 'switch' && !n.startsWith('vlan')) {
      if (i.mode === 'trunk') {
        if (i.native && i.native !== 1) L.push(` switchport trunk native vlan ${i.native}`)
        if (i.allowed && i.allowed !== 'all') L.push(` switchport trunk allowed vlan ${fmtList(i.allowed)}`)
        L.push(' switchport mode trunk')
      } else {
        if (i.accessVlan && i.accessVlan !== 1) L.push(` switchport access vlan ${i.accessVlan}`)
        L.push(' switchport mode access')
      }
    }
    if (i.encap !== undefined) L.push(` encapsulation dot1Q ${i.encap}${i.encapNative ? ' native' : ''}`)
    L.push(i.ip ? ` ip address ${ipStr(i.ip.addr)} ${ipStr(i.ip.mask)}` : d.kind === 'router' || n.startsWith('vlan') ? ' no ip address' : '')
    if (i.ospf) L.push(` ip ospf ${i.ospf.pid} area ${i.ospf.area}`)
    if (i.shutdown) L.push(' shutdown')
    L.push('!')
  }
  if (d.ospf) {
    L.push(`router ospf ${d.ospf.pid}`)
    if (d.ospf.rid !== undefined) L.push(` router-id ${ipStr(d.ospf.rid)}`)
    for (const p of d.ospf.passive) L.push(` passive-interface ${prettyIf(p)}`)
    for (const n of d.ospf.networks) L.push(` network ${ipStr(n.addr)} ${ipStr(n.wild)} area ${n.area}`)
    L.push('!')
  }
  if (d.gateway !== undefined && d.kind === 'switch') L.push(`ip default-gateway ${ipStr(d.gateway)}`)
  for (const r of d.routes) L.push(`ip route ${ipStr(r.net)} ${ipStr(r.mask)} ${ipStr(r.nh)}${r.ad !== 1 ? ` ${r.ad}` : ''}`)
  L.push('!', 'end')
  return L.filter((l) => l !== '')
    .join('\n')
    .replace('Building configuration...\n!', 'Building configuration...\n\n!')
}

// ---------- ping / traceroute ----------
function iosPing(c: Ctx, ip: number) {
  const r = ping(c.sb, c.d.id, ip)
  c.anim = { path: r.path, ok: r.ok }
  const marks = r.ok ? '!!!!!' : r.fail === 'unreachable' ? 'U.U.U' : r.fail === 'loop' ? '&&&&&' : '.....'
  say(c, `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${ipStr(ip)}, timeout is 2 seconds:`)
  say(c, marks, r.ok ? 'ok' : 'err')
  say(c, r.ok ? 'Success rate is 100 percent (5/5), round-trip min/avg/max = 1/1/2 ms' : 'Success rate is 0 percent (0/5)')
}

function iosTrace(c: Ctx, ip: number) {
  const w = walk(c.sb, c.d.id, ip)
  c.anim = { path: w.path, ok: w.ok }
  say(c, `Type escape sequence to abort.\nTracing the route to ${ipStr(ip)}`)
  w.hops.slice(0, 30).forEach((h, k) => say(c, `  ${k + 1} ${ipStr(h.ip)} 1 msec 1 msec 0 msec`))
  if (!w.ok && w.fail !== 'loop') {
    const k = w.hops.length + 1
    say(c, w.fail === 'unreachable' ? `  ${k} ${ipStr(w.atIp ?? 0)} !H  !H  !H` : `  ${k}  *  *  *`, 'err')
  }
}

function pcPing(c: Ctx, ip: number) {
  const r = ping(c.sb, c.d.id, ip)
  c.anim = { path: r.path, ok: r.ok }
  const target = dev(c.sb, r.at ?? '')
  const routers = r.hops.filter((h) => dev(c.sb, h.dev)?.kind === 'router' && h.dev !== r.at).length
  const ttl = (target?.kind === 'pc' ? 128 : 255) - routers
  const lines = [`Pinging ${ipStr(ip)} with 32 bytes of data:`]
  for (let k = 0; k < 4; k++)
    lines.push(
      r.ok
        ? `Reply from ${ipStr(ip)}: bytes=32 time<1ms TTL=${ttl}`
        : r.fail === 'unreachable'
          ? `Reply from ${ipStr(r.atIp ?? 0)}: Destination host unreachable.`
          : r.fail === 'loop'
            ? `Reply from ${ipStr(r.atIp ?? 0)}: TTL expired in transit.`
            : r.fail === 'nogw' || r.fail === 'noip'
              ? 'PING: transmit failed. General failure.'
              : 'Request timed out.',
    )
  say(c, lines.join('\n'), r.ok ? 'ok' : 'err')
  const got = r.ok || r.fail === 'unreachable' || r.fail === 'loop' ? 4 : 0
  say(c, `\nPing statistics for ${ipStr(ip)}:\n    Packets: Sent = 4, Received = ${got}, Lost = ${4 - got} (${(4 - got) * 25}% loss)`)
  if (r.fail === 'nogw') say(c, '(Byte: that address is outside this PC\u2019s subnet and it has no default gateway in its subnet.)', 'dim')
  if (r.fail === 'noip') say(c, '(Byte: this PC has no IP address yet. Try: ip 192.168.1.10 255.255.255.0 192.168.1.1)', 'dim')
  if (r.fail === 'loop')
    say(c, '(Byte: routing loop. Two routers keep handing this packet to each other until its TTL runs out. Try tracert.)', 'dim')
}

function pcTrace(c: Ctx, ip: number) {
  const w = walk(c.sb, c.d.id, ip)
  c.anim = { path: w.path, ok: w.ok }
  const L = [`Tracing route to ${ipStr(ip)} over a maximum of 30 hops`, '']
  w.hops.slice(0, 30).forEach((h, k) => L.push(`  ${String(k + 1).padStart(2)}    <1 ms    <1 ms    <1 ms  ${ipStr(h.ip)}`))
  if (!w.ok && w.fail !== 'loop') {
    const k = w.hops.length + 1
    L.push(
      w.fail === 'unreachable'
        ? `  ${String(k).padStart(2)}  ${ipStr(w.atIp ?? 0)}  reports: Destination host unreachable.`
        : `  ${String(k).padStart(2)}     *        *        *     Request timed out.`,
    )
  }
  L.push('', 'Trace complete.')
  say(c, L.join('\n'), w.ok ? undefined : 'err')
}

// ---------- PC ----------
function runPc(c: Ctx, raw: string) {
  const t = norm(raw).split(' ')
  const i = c.d.ifaces.fastethernet0
  if (t[0] === '?' || t[0] === 'help') {
    return say(
      c,
      [
        'ip <address> <mask> [gateway]   e.g. ip 192.168.1.10 255.255.255.0 192.168.1.1',
        'ip <address>/<prefix> [gateway] e.g. ip 192.168.1.10/24 192.168.1.1',
        'ipconfig',
        'ping <address>',
        'tracert <address>',
      ].join('\n'),
      'dim',
    )
  }
  if (t[0] === 'ipconfig') {
    return say(
      c,
      `FastEthernet0 Connection:\n\n   IPv4 Address. . . . . . . . . . . : ${i.ip ? ipStr(i.ip.addr) : '0.0.0.0'}\n   Subnet Mask . . . . . . . . . . . : ${i.ip ? ipStr(i.ip.mask) : '0.0.0.0'}\n   Default Gateway . . . . . . . . . : ${c.d.gateway !== undefined ? ipStr(c.d.gateway) : ''}`,
    )
  }
  if ((t[0] === 'ping' || t[0] === 'tracert') && t.length === 2) {
    const ip = parseIp(t[1])
    if (ip === null) return say(c, `Ping request could not find host ${t[1]}. Please check the name and try again.`, 'err')
    return t[0] === 'ping' ? pcPing(c, ip) : pcTrace(c, ip)
  }
  if (t[0] === 'ip' && (t.length === 2 || t.length === 3 || t.length === 4)) {
    let addr: number | null
    let mask: number | null
    let gw: number | null = null
    if (t[1].includes('/')) {
      const [a, l] = t[1].split('/')
      addr = parseIp(a)
      mask = /^\d+$/.test(l) && Number(l) <= 32 ? lenMask(Number(l)) : null
      if (t[2]) gw = parseIp(t[2])
      if (t.length === 4) return say(c, 'Use either ip <address>/<prefix> [gateway] or ip <address> <mask> [gateway].', 'err')
    } else {
      addr = parseIp(t[1])
      mask = t[2] ? parseIp(t[2]) : null
      if (t[3]) gw = parseIp(t[3])
    }
    if (addr === null || mask === null || !isMask(mask)) return say(c, 'Invalid address or mask.', 'err')
    if ((t[1].includes('/') ? t[2] : t[3]) && gw === null) return say(c, 'Invalid gateway address.', 'err')
    const len = maskLen(mask)
    if (len < 31 && (netOf(addr, mask) === addr || (addr | ~mask) >>> 0 === addr))
      return say(c, `${ipStr(addr)} is the network or broadcast address of that subnet. Pick a host address.`, 'err')
    if (gw !== null && !sameNet(gw, addr, mask))
      return say(c, `The gateway ${ipStr(gw)} must be in the PC's own subnet (${ipStr(netOf(addr, mask))}/${len}).`, 'err')
    i.ip = { addr, mask }
    c.d.gateway = gw ?? undefined
    return say(c, `PC1 : ${ipStr(addr)} ${ipStr(mask)}${gw !== null ? ` gateway ${ipStr(gw)}` : ''}`.replace('PC1', c.d.name), 'ok')
  }
  say(c, `'${raw.trim()}' is not recognized. Type ? for the PC commands.`, 'err')
}

// ---------- Output filters: show ... | include / exclude / begin / section ----------
const FILTERS = ['include', 'exclude', 'begin', 'section'] as const

/** IOS matches the filter as a regular expression, case-sensitive; fall back to plain text if it is not a valid one. */
function matcher(text: string) {
  try {
    const re = new RegExp(text)
    return (l: string) => re.test(l)
  } catch {
    return (l: string) => l.includes(text)
  }
}

function piped(sb0: Sandbox, devId: string, mode0: Mode, input: string): CliResult {
  const bad = (msg = "% Invalid input detected at '^' marker."): CliResult => ({ sb: sb0, mode: mode0, out: [{ text: msg, tone: 'err' }] })
  const at = input.indexOf('|')
  const cmd = input.slice(0, at).trim()
  const m = input
    .slice(at + 1)
    .trim()
    .match(/^(\S+)(?:\s+(.+))?$/)
  const kw = m && FILTERS.filter((f) => f.startsWith(m[1].toLowerCase()))
  if (!m || !kw || kw.length !== 1) return bad()
  if (!m[2]) return bad('% Incomplete command.')
  const first = norm(cmd).split(' ')
  const verb = first[0] === 'do' && mode0.m !== 'exec' ? first[1] : first[0]
  if (!verb || verb.length < 2 || !'show'.startsWith(verb))
    return bad('% Output filters (| include, | exclude, | begin, | section) work on show commands.')
  const r = run(sb0, devId, mode0, cmd)
  if (r.out.some((l) => l.tone === 'err')) return r
  const hit = matcher(m[2].trim())
  const lines = r.out.flatMap((l) => l.text.split('\n').map((text) => ({ text, tone: l.tone })))
  let keep: typeof lines
  switch (kw[0]) {
    case 'include':
      keep = lines.filter((l) => hit(l.text))
      break
    case 'exclude':
      keep = lines.filter((l) => !hit(l.text))
      break
    case 'begin': {
      const k = lines.findIndex((l) => hit(l.text))
      keep = k < 0 ? [] : lines.slice(k)
      break
    }
    case 'section': {
      // A matching top-level line brings its indented lines with it; a matching indented line comes with its parent.
      keep = []
      let parent = -1
      let taking = false
      lines.forEach((l, k) => {
        const indented = l.text.startsWith(' ')
        if (!indented) {
          parent = k
          taking = hit(l.text)
          if (taking) keep.push(l)
        } else if (taking) keep.push(l)
        else if (hit(l.text)) {
          if (parent >= 0 && !keep.includes(lines[parent])) keep.push(lines[parent])
          keep.push(l)
        }
      })
      break
    }
  }
  return { ...r, out: keep }
}

// ---------- Entry point ----------
export function run(sb0: Sandbox, devId: string, mode0: Mode, raw: string): CliResult {
  const sb: Sandbox = structuredClone(sb0)
  const d = dev(sb, devId)!
  const c: Ctx = { sb, d, mode: mode0, out: [] }
  const input = raw.trim()
  if (!input) return { sb: sb0, mode: mode0, out: [] }
  if (d.kind !== 'pc' && input.includes('|')) return piped(sb0, devId, mode0, input)
  if (d.kind === 'pc') {
    runPc(c, input)
    return { sb, mode: mode0, out: c.out, anim: c.anim }
  }

  // "interface vlan 1" is written with a space on real switches; glue it so it parses as one interface.
  let text = canonIfaces(input).replace(/^(in[a-z]*) vlan (\d+)$/, (m, k: string, n: string) => ('interface'.startsWith(k) ? `${k} vlan${n}` : m))
  let mode = mode0
  // "do" runs an exec command from any config mode.
  if (mode.m !== 'exec' && /^do\s/.test(text)) {
    text = text.slice(3)
    mode = { m: 'exec' }
  }
  const toks = norm(text).split(' ')

  if (toks[0] === '?' || toks[toks.length - 1] === '?') {
    const list = CMDS.filter((k) => k.modes.includes(mode.m) && k.kinds.includes(d.kind)).map((k) => k.pat.replace('<if>', '<interface>'))
    list.push(...(mode.m === 'exec' ? [] : ['exit', 'end', 'do <exec command>']))
    say(c, list.join('\n'), 'dim')
    return { sb: sb0, mode: mode0, out: c.out }
  }
  if (mode0.m !== 'exec' && (toks.join(' ') === 'end' || (toks.length === 1 && 'end'.startsWith(toks[0]) && toks[0].length >= 2)))
    return { sb: sb0, mode: { m: 'exec' }, out: [] }
  if (mode0.m !== 'exec' && toks.length === 1 && 'exit'.startsWith(toks[0]) && toks[0].length >= 2)
    return {
      sb: sb0,
      mode: mode0.m === 'config' ? { m: 'exec' } : { m: 'config' },
      out: [],
    }

  const hits: { k: Cmd; a: Arg[] }[] = []
  let incomplete = false
  const tryMode = (m: Mode['m']) => {
    for (const k of CMDS.filter((k) => k.modes.includes(m) && k.kinds.includes(d.kind))) {
      const r = matchPat(toks, k.pat, d)
      if (r === 'incomplete') incomplete = true
      else if (r) hits.push({ k, a: r })
    }
  }
  tryMode(mode.m)
  // Like IOS, a sub-mode also takes global commands, and typing one leaves the sub-mode.
  const viaGlobal = !hits.length && mode.m !== 'exec' && mode.m !== 'config'
  if (viaGlobal) tryMode('config')
  // A literal keyword beats a value slot ("allowed vlan add 20" is not "allowed vlan <list>").
  const best =
    hits.length > 1
      ? hits.filter(
          (h) =>
            h.k.pat.split(' ').filter((w) => !w.includes('<')).length ===
            Math.max(...hits.map((x) => x.k.pat.split(' ').filter((w) => !w.includes('<')).length)),
        )
      : hits
  if (best.length === 0) {
    const other = CMDS.some((k) => k.kinds.includes(d.kind) && matchPat(toks, k.pat, d) && !k.modes.includes(mode.m))
    say(
      c,
      incomplete
        ? '% Incomplete command.'
        : other
          ? `% Invalid input: that command belongs in another mode (you are in ${promptOf(d, mode0)}).`
          : "% Invalid input detected at '^' marker.",
      'err',
    )
    return { sb: sb0, mode: mode0, out: c.out }
  }
  if (best.length > 1 && new Set(best.map((h) => h.k.pat)).size > 1) {
    say(c, `% Ambiguous command:  "${input}"`, 'err')
    return { sb: sb0, mode: mode0, out: c.out }
  }
  c.mode = mode0.m === 'exec' || mode.m !== 'exec' ? mode0 : mode
  const next = best[0].k.run(c, best[0].a)
  return { sb, mode: next ?? (viaGlobal ? { m: 'config' } : mode0), out: c.out, anim: c.anim }
}
