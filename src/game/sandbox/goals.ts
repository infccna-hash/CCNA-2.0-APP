import { t } from '../../i18n'
import type { Device, Sandbox } from './model'
import { computeOspf, dev, ping } from './net'

// Build goals: small networks to put together from scratch. Each is checked on the live
// sandbox after every command, by really pinging between the devices you placed.

export interface BuildGoal {
  id: string
  title: string
  brief: string
  hint: string
  xp: number
  met: (sb: Sandbox) => boolean
}

interface Pair {
  a: Device
  b: Device
  hops: { dev: string; ip: number }[]
  path: string[]
}

/** Every PC pair (and PC to switch) that can ping each other right now. */
function pingPairs(sb: Sandbox, toSwitches = false): Pair[] {
  const pcs = sb.devices.filter((d) => d.kind === 'pc' && d.ifaces.fastethernet0.ip)
  const targets = toSwitches ? sb.devices.filter((d) => d.kind === 'switch') : pcs
  const out: Pair[] = []
  for (const a of pcs)
    for (const b of targets) {
      if (a === b || (!toSwitches && a.id > b.id)) continue
      for (const i of Object.values(b.ifaces)) {
        if (!i.ip) continue
        const r = ping(sb, a.id, i.ip.addr)
        if (r.ok) {
          out.push({ a, b, hops: r.hops, path: r.path })
          break
        }
      }
    }
  return out
}

const kindOn = (sb: Sandbox, ids: string[], kind: Device['kind']) => new Set(ids.filter((id) => dev(sb, id)?.kind === kind))
const routersIn = (sb: Sandbox, p: Pair) =>
  kindOn(
    sb,
    p.hops.map((h) => h.dev),
    'router',
  )

export const buildGoals: BuildGoal[] = [
  {
    id: 'b-lan',
    title: t('Switched LAN'),
    brief: t('Two PCs on one switch, in the same subnet, ping each other.'),
    hint: t('Add a switch and two PCs, cable both PCs to it, then on each PC: ip 192.168.1.10/24 (and .11 on the other). Ping from one to the other.'),
    xp: 20,
    met: (sb) => pingPairs(sb).some((p) => routersIn(sb, p).size === 0 && kindOn(sb, p.path, 'switch').size > 0),
  },
  {
    id: 'b-routed',
    title: t('Two subnets, one router'),
    brief: t('PCs in two different subnets ping each other through a router.'),
    hint: t('Router ports start shut down: no shutdown on each. Give each port an address in its PC\u2019s subnet, and set that address as the PC\u2019s gateway.'),
    xp: 30,
    met: (sb) => pingPairs(sb).some((p) => routersIn(sb, p).size >= 1 && !sameSubnet(p)),
  },
  {
    id: 'b-roas',
    title: t('Router on a stick'),
    brief: t('PCs in two VLANs on one switch ping each other through router subinterfaces on a single trunk.'),
    hint: t('Switch: switchport access vlan 10 / 20 on the PC ports, switchport mode trunk on the router port. Router: interface g0/0.10, encapsulation dot1q 10, ip address, then the same for .20. Do not forget no shutdown on g0/0.'),
    xp: 40,
    met: (sb) =>
      pingPairs(sb).some((p) => {
        if (sameSubnet(p)) return false
        const r = p.hops.map((h) => dev(sb, h.dev)!).find((d) => d.kind === 'router')
        if (!r) return false
        const sub = Object.entries(r.ifaces).filter(([n, i]) => n.includes('.') && i.ip && i.encap)
        return sub.some(([, i]) => i.ip!.addr === p.hops.find((h) => h.dev === r.id)!.ip)
      }),
  },
  {
    id: 'b-static',
    title: t('Static highway'),
    brief: t('Two PCs ping across three routers in a row, using static routes only (no OSPF).'),
    hint: t('Each router needs a route to every subnet it is not connected to, and the replies need routes back. A default route (ip route 0.0.0.0 0.0.0.0 <next hop>) on the edge routers saves typing.'),
    xp: 50,
    met: (sb) => !sb.devices.some((d) => d.ospf) && pingPairs(sb).some((p) => routersIn(sb, p).size >= 3),
  },
  {
    id: 'b-ospf',
    title: t('OSPF does the work'),
    brief: t('Two PCs ping across three routers with OSPF learning every route (no static routes).'),
    hint: t('router ospf 1, then network <subnet> <wildcard> area 0 for each connected subnet. Every router in area 0. Check show ip ospf neighbor.'),
    xp: 50,
    met: (sb) => {
      if (sb.devices.some((d) => d.kind === 'router' && d.routes.length)) return false
      const o = computeOspf(sb)
      return pingPairs(sb).some((p) => {
        const rs = routersIn(sb, p)
        return rs.size >= 3 && [...rs].every((id) => (o.routes.get(id) ?? []).length > 0)
      })
    },
  },
  {
    id: 'b-mgmt',
    title: t('Remote switch login'),
    brief: t('A PC in another subnet pings a switch\u2019s management address (its VLAN 1 SVI), through a router.'),
    hint: t('On the switch: interface vlan 1, ip address, no shutdown, then ip default-gateway <router address>. Without the gateway the switch cannot answer anyone off its own subnet.'),
    xp: 30,
    met: (sb) =>
      pingPairs(sb, true).some((p) => {
        const sw = p.b
        const svi = Object.values(sw.ifaces).find((i) => i.ip)
        const pc = p.a.ifaces.fastethernet0.ip!
        return !!svi && (svi.ip!.addr & pc.mask) >>> 0 !== (pc.addr & pc.mask) >>> 0 && routersIn(sb, p).size >= 1
      }),
  },
]

function sameSubnet(p: Pair) {
  const a = p.a.ifaces.fastethernet0.ip!
  const b = p.b.ifaces.fastethernet0.ip!
  return (a.addr & a.mask) >>> 0 === (b.addr & a.mask) >>> 0
}

/** Goals met by the current build (whether or not they were already cleared). */
export const metGoals = (sb: Sandbox) => buildGoals.filter((g) => g.met(sb)).map((g) => g.id)
