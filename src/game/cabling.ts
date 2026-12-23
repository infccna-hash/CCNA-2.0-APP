// Cable Run: pick the right cable for a link, with Auto MDI-X turned off.
// Copper (UTP) reaches 100 m. Past that it is fiber: multimode for a few hundred meters
// (cheaper), single-mode for kilometers.

import { t } from '../i18n'

export type Node = 'pc' | 'server' | 'router' | 'firewall' | 'switch'
export type Cable = 'straight' | 'crossover' | 'multimode' | 'singlemode'

export const NODE_NAME: Record<Node, string> = {
  pc: t('PC'),
  server: t('Server'),
  router: t('Router'),
  firewall: t('Firewall'),
  switch: t('Switch'),
}

const PLURAL: Record<Node, string> = {
  pc: t('PCs'),
  server: t('servers'),
  router: t('routers'),
  firewall: t('firewalls'),
  switch: t('switches'),
}

export const CABLE_NAME: Record<Cable, string> = {
  straight: t('Straight-through'),
  crossover: t('Crossover'),
  multimode: t('Multimode fiber'),
  singlemode: t('Single-mode fiber'),
}

export const COPPER_MAX_M = 100
/** Multimode is the right pick up to here (10GBASE-SR reaches 400 m); past it, single-mode. */
export const MULTIMODE_MAX_M = 400

/** Pins a device transmits on over 10/100 Mbps copper. Everything except a switch sends on 1-2. */
export const txPins = (n: Node): '1-2' | '3-6' => (n === 'switch' ? '3-6' : '1-2')
export const rxPins = (n: Node): '1-2' | '3-6' => (txPins(n) === '1-2' ? '3-6' : '1-2')

export function rightCable(a: Node, b: Node, meters: number): Cable {
  if (meters > MULTIMODE_MAX_M) return 'singlemode'
  if (meters > COPPER_MAX_M) return 'multimode'
  return txPins(a) === txPins(b) ? 'crossover' : 'straight'
}

export function distance(m: number) {
  return m >= 1000 ? `${m / 1000} km` : `${m} m`
}

/** Why this cable, in one or two sentences. */
export function why(a: Node, b: Node, meters: number): string {
  const c = rightCable(a, b, meters)
  if (c === 'singlemode')
    return t('{length} is far beyond copper (100 m) and multimode (a few hundred meters). Only single-mode fiber reaches.', { length: distance(meters) })
  if (c === 'multimode') return t("{length} is past copper's 100 m. Multimode fiber covers it and costs less than single-mode.", { length: distance(meters) })
  const A = NODE_NAME[a]
  const B = NODE_NAME[b]
  if (c === 'crossover')
    return a === b
      ? t("Both {devices} send on pins {pins}. A crossover turns each one's send pins into the other's receive pins.", { devices: PLURAL[a], pins: txPins(a) })
      : t("{a} and {b} both send on pins {pins}. A crossover turns each one's send pins into the other's receive pins.", { a: A, b: B, pins: txPins(a) })
  return t('{a} sends on {tx} and {b} receives on {rx}: the same pins, so the wires go straight through.', { a: A, tx: txPins(a), b: B, rx: rxPins(b) })
}

export interface RunLink {
  a: Node
  b: Node
  meters: number
}

// Links that make sense in a real network. Long runs are only between infrastructure.
const COPPER_PAIRS: [Node, Node][] = [
  ['pc', 'switch'],
  ['server', 'switch'],
  ['router', 'switch'],
  ['firewall', 'switch'],
  ['switch', 'switch'],
  ['router', 'router'],
  ['pc', 'pc'],
  ['router', 'firewall'],
  ['pc', 'router'],
  ['server', 'router'],
]
const LONG_PAIRS: [Node, Node][] = [
  ['switch', 'switch'],
  ['router', 'router'],
  ['router', 'switch'],
  ['router', 'firewall'],
]
const COPPER_M = [2, 3, 5, 10, 15, 25, 40, 50, 70, 90]
const MULTI_M = [150, 200, 250, 300, 350]
const SINGLE_M = [2000, 3000, 5000, 10000, 20000, 30000]

/** n links for one run: mostly copper, with some multimode and single-mode runs mixed in. */
export function makeRun(n: number, rand: () => number = Math.random): RunLink[] {
  const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
  const out: RunLink[] = []
  for (let i = 0; i < n; i++) {
    const r = rand()
    const [x, y] = r < 0.65 ? pick(COPPER_PAIRS) : pick(LONG_PAIRS)
    const meters = r < 0.65 ? pick(COPPER_M) : r < 0.83 ? pick(MULTI_M) : pick(SINGLE_M)
    out.push(rand() < 0.5 ? { a: x, b: y, meters } : { a: y, b: x, meters })
  }
  return out
}

/** How the four copper pins on side A land on side B for a cable. */
export function wiring(c: Cable): [number, number][] {
  return c === 'crossover'
    ? [
        [1, 3],
        [2, 6],
        [3, 1],
        [6, 2],
      ]
    : [
        [1, 1],
        [2, 2],
        [3, 3],
        [6, 6],
      ]
}
