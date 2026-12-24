import { type Mode, run } from './sandbox/cli'
import { type Kind, type Sandbox, emptySandbox, newDevice, parseIp } from './sandbox/model'
import { ping } from './sandbox/net'

// Blackout runs: a working network with several faults planted at once, and a clock.
// They run on the Free Build engine, so nothing is scripted: any fix that really works counts.

/** Config lines for one device, typed from global config: [device, ...lines]. For a PC, its own commands. */
export type Cfg = [string, ...string[]]

export interface Fault {
  id: string
  title: string // what was wrong, for the debrief
  hint: string // where to look and what to compare, without the command
  why: string // the lesson, for the debrief
  breaks: Cfg[]
  fix: Cfg[]
}

/** A service to restore: a ping that must work, or a design rule the fix must respect. */
export type Check = { label: string; from: string; to: string } | { label: string; rule: (sb: Sandbox) => boolean }

export interface Incident {
  id: string
  title: string
  requires: string // lesson id that unlocks it
  district: string
  brief: string
  ticket: string[] // the design as documented: what the addresses and VLANs should be
  draw: number // faults planted per run
  minutes: number
  devices: { name: string; kind: Kind; x: number; y: number }[]
  links: [string, string][] // "R1 gigabitethernet0/0"
  setup: Cfg[]
  faults: Fault[] // the pool each run draws from
  checks: Check[]
}

export function applyCfg(sb: Sandbox, cfgs: Cfg[]): Sandbox {
  for (const [name, ...lines] of cfgs) {
    const pc = sb.devices.find((d) => d.id === name)?.kind === 'pc'
    let mode: Mode = { m: 'exec' }
    for (const line of pc ? lines : ['configure terminal', ...lines, 'end']) {
      const r = run(sb, name, mode, line)
      const err = r.out.find((o) => o.tone === 'err')
      if (err) throw new Error(`${name}: "${line}" -> ${err.text}`)
      sb = r.sb
      mode = r.mode
    }
  }
  return sb
}

/** Place, cable and configure a prepared network. Device ids are their names. */
export function buildNet(net: Pick<Incident, 'devices' | 'links' | 'setup'>): Sandbox {
  const sb = emptySandbox()
  for (const d of net.devices) sb.devices.push({ ...newDevice(sb, d.kind, d.x, d.y), id: d.name, name: d.name })
  const end = (s: string) => {
    const [dev, port] = s.split(' ')
    return { dev, port }
  }
  sb.links = net.links.map(([a, b]) => ({ a: end(a), b: end(b) }))
  sb.seq = sb.devices.length + 1
  return applyCfg(sb, net.setup)
}

/** The network as designed, before anything is broken. */
export const healthy = (inc: Incident): Sandbox => buildNet(inc)

export const breakNet = (inc: Incident, faults: Fault[]) =>
  applyCfg(
    healthy(inc),
    faults.flatMap((f) => f.breaks),
  )

/** Pick this run's faults at random from the pool. */
export function drawFaults(inc: Incident, rnd: () => number = Math.random): Fault[] {
  const pool = [...inc.faults]
  const out: Fault[] = []
  while (out.length < inc.draw) out.push(...pool.splice(Math.floor(rnd() * pool.length), 1))
  return out
}

export const passes = (sb: Sandbox, c: Check) => ('rule' in c ? c.rule(sb) : ping(sb, c.from, parseIp(c.to)!).ok)

export const allPass = (inc: Incident, sb: Sandbox) => inc.checks.every((c) => passes(sb, c))

/**
 * Faults still in the player's network. A fault is gone when repairing only the others is enough,
 * so every valid repair counts, not just ours. Null: even repairing them all is not enough,
 * because something that was working got changed too.
 */
export function liveFaults(inc: Incident, sb: Sandbox, planted: Fault[]): Fault[] | null {
  const without = (skip?: Fault) =>
    applyCfg(
      sb,
      planted.filter((f) => f !== skip).flatMap((f) => f.fix),
    )
  try {
    if (!allPass(inc, without())) return null
    return planted.filter((f) => !allPass(inc, without(f)))
  } catch {
    return null // a repair no longer applies on top of what the player changed
  }
}

export const MAX_HINTS = 3

/** First win: 15 XP per fault, +15 with half the clock left, -5 per hint. Replays: 10. */
export function incidentXp(inc: Incident, first: boolean, usedMs: number, hints: number) {
  if (!first) return 10
  const fast = usedMs <= (inc.minutes * 60_000) / 2
  return inc.draw * 15 + (fast ? 15 : 0) - hints * 5
}

export const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
