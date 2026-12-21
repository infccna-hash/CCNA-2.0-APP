// Free-build sandbox: the data model. Plain JSON, so it saves to localStorage as is.

export type Kind = 'router' | 'switch' | 'pc'

export interface IpAddr {
  addr: number // 32-bit unsigned
  mask: number
}

export interface Iface {
  shutdown: boolean
  ip?: IpAddr
  // Switch ports (Layer 2)
  mode?: 'access' | 'trunk'
  accessVlan?: number
  allowed?: number[] | 'all'
  native?: number
  // Router subinterfaces: the 802.1Q tag they answer to
  encap?: number
  encapNative?: boolean // "encapsulation dot1q N native": this VLAN is the trunk's untagged one
  ospf?: { pid: number; area: number } // "ip ospf <pid> area <a>" on the interface
}

export interface StaticRoute {
  net: number
  mask: number
  nh: number
  ad: number
}

export interface Ospf {
  pid: number
  rid?: number // router-id command
  networks: { addr: number; wild: number; area: number }[]
  passive: string[]
}

export interface Device {
  id: string
  kind: Kind
  name: string
  x: number
  y: number
  ifaces: Record<string, Iface> // canonical lower-case names, e.g. gigabitethernet0/0, gigabitethernet0/0.10, vlan1
  gateway?: number // PC default gateway, or a switch's ip default-gateway
  routes: StaticRoute[]
  ospf?: Ospf
  vlans: Record<number, string> // switch VLAN database
}

export interface End {
  dev: string
  port: string
}

export interface Link {
  a: End
  b: End
}

export interface Sandbox {
  devices: Device[]
  links: Link[]
  seq: number
}

// ---------- IP helpers ----------
export function parseIp(s: string): number | null {
  const m = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!m) return null
  const o = m.slice(1).map(Number)
  if (o.some((x) => x > 255)) return null
  return ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0
}

export const ipStr = (n: number) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.')

export function maskLen(mask: number) {
  let n = 0
  for (let i = 31; i >= 0 && (mask >>> i) & 1; i--) n++
  return n
}

export const lenMask = (len: number) => (len === 0 ? 0 : (0xffffffff << (32 - len)) >>> 0)

export const isMask = (m: number) => lenMask(maskLen(m)) === m

export const netOf = (addr: number, mask: number) => (addr & mask) >>> 0

export const sameNet = (a: number, b: number, mask: number) => netOf(a, mask) === netOf(b, mask)

// ---------- Ports ----------
export const PORTS: Record<Kind, string[]> = {
  router: ['gigabitethernet0/0', 'gigabitethernet0/1', 'gigabitethernet0/2', 'gigabitethernet0/3'],
  switch: [...Array.from({ length: 8 }, (_, i) => `fastethernet0/${i + 1}`), 'gigabitethernet0/1', 'gigabitethernet0/2'],
  pc: ['fastethernet0'],
}

const PRETTY: [string, string, string][] = [
  ['gigabitethernet', 'GigabitEthernet', 'Gi'],
  ['fastethernet', 'FastEthernet', 'Fa'],
  ['vlan', 'Vlan', 'Vl'],
]

export function prettyIf(name: string, short = false) {
  for (const [low, long, abbr] of PRETTY) if (name.startsWith(low)) return (short ? abbr : long) + name.slice(low.length)
  return name
}

/** The physical port a (sub)interface rides on: gigabitethernet0/0.10 -> gigabitethernet0/0. */
export const parentPort = (name: string) => name.split('.')[0]

export function newDevice(sb: Sandbox, kind: Kind, x: number, y: number): Device {
  const count = sb.devices.filter((d) => d.kind === kind).length + 1
  const prefix = kind === 'router' ? 'R' : kind === 'switch' ? 'SW' : 'PC'
  let name = `${prefix}${count}`
  for (let i = count; sb.devices.some((d) => d.name === name); i++) name = `${prefix}${i + 1}`
  const ifaces: Record<string, Iface> = {}
  for (const p of PORTS[kind]) {
    ifaces[p] =
      kind === 'switch'
        ? {
            shutdown: false,
            mode: 'access',
            accessVlan: 1,
            allowed: 'all',
            native: 1,
          }
        : { shutdown: kind === 'router' } // routers ship with every interface shut down, like real IOS
  }
  if (kind === 'switch') ifaces.vlan1 = { shutdown: true }
  return {
    id: `d${sb.seq}`,
    kind,
    name,
    x,
    y,
    ifaces,
    routes: [],
    vlans: kind === 'switch' ? { 1: 'default' } : {},
  }
}

export const emptySandbox = (): Sandbox => ({ devices: [], links: [], seq: 1 })

export const peerOf = (sb: Sandbox, dev: string, port: string): End | undefined => {
  for (const l of sb.links) {
    if (l.a.dev === dev && l.a.port === port) return l.b
    if (l.b.dev === dev && l.b.port === port) return l.a
  }
}

export const freePort = (sb: Sandbox, d: Device) => PORTS[d.kind].find((p) => !peerOf(sb, d.id, p))
