import { PORTS, type Device, type IpAddr, type Sandbox, netOf, parentPort, peerOf, sameNet, type End } from './model'

// Free-build sandbox: the network itself. Frames really cross switches by VLAN, routers really
// route by longest prefix and administrative distance, ARP needs the next hop in the same
// broadcast domain, and a ping only succeeds if the reply finds its way back too.

export const dev = (sb: Sandbox, id: string) => sb.devices.find((d) => d.id === id)

/** Physical port: configured up, cabled, and the far end not shut down. */
export function physUp(sb: Sandbox, d: Device, port: string) {
  const ifc = d.ifaces[port]
  if (!ifc || ifc.shutdown) return false
  const p = peerOf(sb, d.id, port)
  if (!p) return false
  const pd = dev(sb, p.dev)
  return !!pd && !pd.ifaces[p.port]?.shutdown
}

const allows = (allowed: number[] | 'all' | undefined, v: number) => !allowed || allowed === 'all' || allowed.includes(v)

/** Does this switch carry the VLAN on at least one live port? (an SVI needs that to come up) */
function vlanActive(sb: Sandbox, d: Device, v: number) {
  if (!(v in d.vlans)) return false
  return PORTS.switch.some((p) => {
    const i = d.ifaces[p]
    if (!physUp(sb, d, p)) return false
    return i.mode === 'trunk' ? allows(i.allowed, v) : i.accessVlan === v
  })
}

/** Layer 3 interface status (line protocol). */
export function l3Up(sb: Sandbox, d: Device, name: string) {
  const ifc = d.ifaces[name]
  if (!ifc || ifc.shutdown) return false
  if (name.startsWith('vlan')) return vlanActive(sb, d, Number(name.slice(4)))
  return physUp(sb, d, parentPort(name))
}

export interface Ep {
  dev: string
  iface: string
  ip: IpAddr
  path: string[] // device ids the frame crossed, ending at this endpoint
}

/** Every Layer 3 interface reachable at Layer 2 (same broadcast domain) from one interface. */
export function l2Reach(sb: Sandbox, devId: string, iface: string): Ep[] {
  const out: Ep[] = []
  const seen = new Set<string>()
  const d = dev(sb, devId)
  if (!d || !l3Up(sb, d, iface)) return out

  const processVlan = (sw: Device, v: number, path: string[]) => {
    const key = `${sw.id}:${v}`
    if (seen.has(key) || !(v in sw.vlans)) return
    seen.add(key)
    const svi = sw.ifaces[`vlan${v}`]
    if (svi?.ip && !svi.shutdown) out.push({ dev: sw.id, iface: `vlan${v}`, ip: svi.ip, path })
    for (const p of PORTS.switch) {
      const i = sw.ifaces[p]
      if (!physUp(sb, sw, p)) continue
      const peer = peerOf(sb, sw.id, p)!
      if (i.mode === 'trunk') {
        if (allows(i.allowed, v)) arrive(peer, v === (i.native ?? 1) ? null : v, path)
      } else if (i.accessVlan === v) arrive(peer, null, path)
    }
  }

  const arrive = (end: End, tag: number | null, path: string[]) => {
    const pd = dev(sb, end.dev)
    const ifc = pd?.ifaces[end.port]
    if (!pd || !ifc || ifc.shutdown) return
    const here = [...path, pd.id]
    if (pd.kind === 'switch') {
      if (ifc.mode === 'trunk') {
        const v = tag ?? ifc.native ?? 1
        if (allows(ifc.allowed, v)) processVlan(pd, v, here)
      } else if (tag === null) processVlan(pd, ifc.accessVlan ?? 1, here)
      return
    }
    if (tag === null) {
      if (ifc.ip && ifc.encap === undefined) out.push({ dev: pd.id, iface: end.port, ip: ifc.ip, path: here })
      // A subinterface set with "encapsulation dot1q N native" sends and receives its VLAN untagged.
      if (pd.kind === 'router')
        for (const [name, sub] of Object.entries(pd.ifaces))
          if (name.startsWith(`${end.port}.`) && sub.encapNative && sub.encap !== undefined && !sub.shutdown && sub.ip)
            out.push({ dev: pd.id, iface: name, ip: sub.ip, path: here })
      return
    }
    if (pd.kind === 'router') {
      for (const [name, sub] of Object.entries(pd.ifaces))
        if (name.startsWith(`${end.port}.`) && sub.encap === tag && !sub.shutdown && sub.ip)
          out.push({ dev: pd.id, iface: name, ip: sub.ip, path: here })
    }
  }

  if (d.kind === 'switch' && iface.startsWith('vlan')) processVlan(d, Number(iface.slice(4)), [d.id])
  else {
    const ifc = d.ifaces[iface]
    const peer = peerOf(sb, d.id, parentPort(iface))
    if (peer) arrive(peer, iface.includes('.') && !ifc.encapNative ? (ifc.encap ?? null) : null, [d.id])
  }
  return out.filter((e) => !(e.dev === devId && e.iface === iface))
}

// ---------- Routing ----------
export interface Route {
  type: 'C' | 'L' | 'S' | 'O'
  net: number
  mask: number
  iface: string
  nh?: number
  ad: number
  metric: number
}

interface OspfState {
  routes: Map<string, Route[]>
  neighbors: Map<string, { rid: string; nbrName: string; addr: number; iface: string }[]>
  enabled: Map<string, { iface: string; area: number; passive: boolean }[]>
}

/** Interfaces where OSPF runs on a router: by interface command or by a matching network statement. */
function ospfIfaces(sb: Sandbox, d: Device) {
  const out: { iface: string; area: number; passive: boolean }[] = []
  if (d.kind !== 'router') return out
  for (const [name, ifc] of Object.entries(d.ifaces)) {
    if (!ifc.ip || !l3Up(sb, d, name)) continue
    let area = ifc.ospf?.area
    if (area === undefined && d.ospf)
      for (const n of d.ospf.networks)
        if ((ifc.ip.addr & ~n.wild) >>> 0 === (n.addr & ~n.wild) >>> 0) {
          area = n.area
          break
        }
    if (area !== undefined)
      out.push({
        iface: name,
        area,
        passive: !!d.ospf?.passive.includes(name),
      })
  }
  return out
}

export function computeOspf(sb: Sandbox): OspfState {
  const routers = sb.devices.filter((d) => d.kind === 'router')
  const enabled = new Map(routers.map((r) => [r.id, ospfIfaces(sb, r)]))
  const neighbors: OspfState['neighbors'] = new Map(routers.map((r) => [r.id, []]))
  // Adjacencies: both ends OSPF-enabled, not passive, same subnet and mask, same area.
  for (const r of routers)
    for (const e of enabled.get(r.id)!) {
      if (e.passive) continue
      const mine = r.ifaces[e.iface].ip!
      for (const ep of l2Reach(sb, r.id, e.iface)) {
        const other = dev(sb, ep.dev)!
        if (other.kind !== 'router') continue
        const oe = enabled.get(other.id)!.find((x) => x.iface === ep.iface)
        if (!oe || oe.passive || oe.area !== e.area) continue
        if (ep.ip.mask !== mine.mask || !sameNet(ep.ip.addr, mine.addr, mine.mask)) continue
        neighbors.get(r.id)!.push({
          rid: other.id,
          nbrName: other.name,
          addr: ep.ip.addr,
          iface: e.iface,
        })
      }
    }
  // Shortest paths (every link costs 1, as GigabitEthernet does with the default reference bandwidth).
  const routes: OspfState['routes'] = new Map()
  for (const r of routers) {
    const dist = new Map<string, number>([[r.id, 0]])
    const first = new Map<string, { addr: number; iface: string }>()
    const queue = [r.id]
    while (queue.length) {
      const cur = queue.shift()!
      for (const n of neighbors.get(cur)!) {
        if (dist.has(n.rid)) continue
        dist.set(n.rid, dist.get(cur)! + 1)
        first.set(n.rid, cur === r.id ? { addr: n.addr, iface: n.iface } : first.get(cur)!)
        queue.push(n.rid)
      }
    }
    const mineNets = new Set(
      Object.entries(r.ifaces)
        .filter(([name, i]) => i.ip && l3Up(sb, r, name))
        .map(([, i]) => `${netOf(i.ip!.addr, i.ip!.mask)}/${i.ip!.mask}`),
    )
    const best = new Map<string, Route>()
    for (const [rid, dst] of dist) {
      if (rid === r.id) continue
      const other = dev(sb, rid)!
      for (const e of enabled.get(rid)!) {
        const ip = other.ifaces[e.iface].ip!
        const key = `${netOf(ip.addr, ip.mask)}/${ip.mask}`
        if (mineNets.has(key)) continue
        const metric = dst + 1
        const prev = best.get(key)
        if (!prev || metric < prev.metric) {
          const f = first.get(rid)!
          best.set(key, {
            type: 'O',
            net: netOf(ip.addr, ip.mask),
            mask: ip.mask,
            iface: f.iface,
            nh: f.addr,
            ad: 110,
            metric,
          })
        }
      }
    }
    routes.set(r.id, [...best.values()])
  }
  return { routes, neighbors, enabled }
}

export function routeTable(sb: Sandbox, d: Device, ospf = computeOspf(sb)): Route[] {
  const table: Route[] = []
  for (const [name, ifc] of Object.entries(d.ifaces)) {
    if (!ifc.ip || !l3Up(sb, d, name)) continue
    table.push({
      type: 'C',
      net: netOf(ifc.ip.addr, ifc.ip.mask),
      mask: ifc.ip.mask,
      iface: name,
      ad: 0,
      metric: 0,
    })
    table.push({
      type: 'L',
      net: ifc.ip.addr,
      mask: 0xffffffff,
      iface: name,
      ad: 0,
      metric: 0,
    })
  }
  if (d.kind !== 'router') return table
  const connected = table.filter((r) => r.type === 'C')
  // Statics and OSPF compete per prefix on administrative distance; the lower one is installed.
  const candidates: Route[] = []
  for (const s of d.routes) {
    const via = connected.find((c) => sameNet(s.nh, c.net, c.mask))
    if (via)
      candidates.push({
        type: 'S',
        net: s.net,
        mask: s.mask,
        iface: via.iface,
        nh: s.nh,
        ad: s.ad,
        metric: 0,
      })
  }
  candidates.push(...(ospf.routes.get(d.id) ?? []))
  const byPrefix = new Map<string, Route>()
  for (const c of candidates) {
    const key = `${c.net}/${c.mask}`
    if (connected.some((x) => x.net === c.net && x.mask === c.mask)) continue
    const prev = byPrefix.get(key)
    if (!prev || c.ad < prev.ad) byPrefix.set(key, c)
  }
  return [...table, ...byPrefix.values()]
}

/** Longest prefix match; ties go to the lower administrative distance. */
export function lookup(table: Route[], dst: number) {
  let best: Route | undefined
  for (const r of table) {
    if (netOf(dst, r.mask) !== r.net) continue
    if (!best || r.mask > best.mask || (r.mask === best.mask && r.ad < best.ad)) best = r
  }
  return best
}

// ---------- Packets ----------
export type WalkFail = 'timeout' | 'unreachable' | 'noip' | 'nogw' | 'loop'

export interface Walk {
  ok: boolean
  fail?: WalkFail
  at: string // device where it ended or died
  atIp?: number // address that reports the failure (for "Reply from X: Destination host unreachable")
  path: string[] // every device crossed, switches included
  hops: { dev: string; ip: number }[] // Layer 3 hops (ingress address of each)
}

/** The Layer 3 interface a host (PC, or a switch's SVI) sends from. */
function hostIface(_sb: Sandbox, d: Device) {
  if (d.kind === 'pc') return d.ifaces.fastethernet0.ip ? 'fastethernet0' : undefined
  return Object.keys(d.ifaces).find((n) => n.startsWith('vlan') && d.ifaces[n].ip && !d.ifaces[n].shutdown)
}

const owns = (sb: Sandbox, d: Device, ip: number) =>
  Object.entries(d.ifaces).some(([name, i]) => i.ip?.addr === ip && (d.kind === 'pc' ? true : l3Up(sb, d, name)))

/** Carry one packet from a device toward an address, hop by hop. */
export function walk(sb: Sandbox, fromId: string, dst: number, ospf = computeOspf(sb)): Walk {
  let cur = dev(sb, fromId)!
  const path = [cur.id]
  const hops: Walk['hops'] = []
  let lastIn: number | undefined
  for (let ttl = 0; ttl < 32; ttl++) {
    if (owns(sb, cur, dst)) return { ok: true, at: cur.id, path, hops }
    let egress: string
    let nh: number
    if (cur.kind === 'router') {
      const r = lookup(routeTable(sb, cur, ospf), dst)
      if (!r)
        return {
          ok: false,
          fail: 'unreachable',
          at: cur.id,
          atIp: lastIn ?? firstIp(cur),
          path,
          hops,
        }
      egress = r.iface
      nh = r.type === 'C' ? dst : r.nh!
    } else {
      const h = hostIface(sb, cur)
      if (!h) return { ok: false, fail: 'noip', at: cur.id, path, hops }
      const ip = cur.ifaces[h].ip!
      egress = h
      if (sameNet(dst, ip.addr, ip.mask)) nh = dst
      else if (cur.gateway !== undefined && sameNet(cur.gateway, ip.addr, ip.mask)) nh = cur.gateway
      else return { ok: false, fail: 'nogw', at: cur.id, path, hops }
    }
    // ARP for the next hop inside the egress interface's broadcast domain.
    const ep = l2Reach(sb, cur.id, egress).find((e) => e.ip.addr === nh)
    if (!ep) return { ok: false, fail: 'timeout', at: cur.id, path, hops }
    path.push(...ep.path.slice(1))
    cur = dev(sb, ep.dev)!
    lastIn = ep.ip.addr
    hops.push({ dev: cur.id, ip: ep.ip.addr })
  }
  return { ok: false, fail: 'loop', at: cur.id, atIp: lastIn, path, hops } // TTL ran out: the last router to receive it reports it
}

const firstIp = (d: Device) => Object.values(d.ifaces).find((i) => i.ip)?.ip?.addr

/** The address a device sources a packet from toward dst. */
export function sourceIp(sb: Sandbox, d: Device, dst: number, ospf = computeOspf(sb)) {
  if (d.kind === 'router') {
    const r = lookup(routeTable(sb, d, ospf), dst)
    return r ? d.ifaces[r.iface].ip?.addr : undefined
  }
  const h = hostIface(sb, d)
  return h ? d.ifaces[h].ip!.addr : undefined
}

export interface PingResult {
  ok: boolean
  fail?: WalkFail
  at?: string
  atIp?: number
  path: string[] // there and back, for the animation
  hops: Walk['hops']
}

/** A ping succeeds only if the echo reaches dst AND the reply makes it back. */
export function ping(sb: Sandbox, fromId: string, dst: number): PingResult {
  const ospf = computeOspf(sb)
  const from = dev(sb, fromId)!
  const src = sourceIp(sb, from, dst, ospf)
  const there = walk(sb, fromId, dst, ospf)
  if (!there.ok || src === undefined)
    return {
      ok: false,
      fail: there.fail ?? 'noip',
      at: there.at,
      atIp: there.atIp,
      path: there.path,
      hops: there.hops,
    }
  const back = walk(sb, there.at, src, ospf)
  const path = [...there.path, ...back.path.slice(1)]
  if (!back.ok) return { ok: false, fail: 'timeout', at: back.at, path, hops: there.hops }
  return { ok: true, at: there.at, path, hops: there.hops }
}
