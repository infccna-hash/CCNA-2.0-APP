import { t } from '../../i18n'
import { type Kind, type Sandbox, freePort, newDevice } from './model'

// Edits to the canvas itself (adding, wiring and removing devices). Each returns a new Sandbox.

export const MAX_DEVICES = 12

export function addDevice(sb: Sandbox, kind: Kind, x: number, y: number, max = MAX_DEVICES): { sb: Sandbox; id?: string } {
  if (sb.devices.length >= max) return { sb }
  const d = newDevice(sb, kind, x, y)
  return {
    sb: { ...sb, devices: [...sb.devices, d], seq: sb.seq + 1 },
    id: d.id,
  }
}

/** Cable a to b on the first free port of each. Fails if either is full or they are already cabled. */
export function connect(sb: Sandbox, a: string, b: string): { sb: Sandbox; error?: string } {
  if (a === b) return { sb, error: t('Pick two different devices.') }
  const da = sb.devices.find((d) => d.id === a)
  const db = sb.devices.find((d) => d.id === b)
  if (!da || !db) return { sb, error: t('Device not found.') }
  if (sb.links.some((l) => (l.a.dev === a && l.b.dev === b) || (l.a.dev === b && l.b.dev === a)))
    return { sb, error: t('{a} and {b} are already cabled.', { a: da.name, b: db.name }) }
  const pa = freePort(sb, da)
  const pb = freePort(sb, db)
  if (!pa || !pb) return { sb, error: t('{device} has no free port left.', { device: (!pa ? da : db).name }) }
  return {
    sb: {
      ...sb,
      links: [...sb.links, { a: { dev: a, port: pa }, b: { dev: b, port: pb } }],
    },
  }
}

export function removeDevice(sb: Sandbox, id: string): Sandbox {
  return {
    ...sb,
    devices: sb.devices.filter((d) => d.id !== id),
    links: sb.links.filter((l) => l.a.dev !== id && l.b.dev !== id),
  }
}

export function removeLink(sb: Sandbox, i: number): Sandbox {
  return { ...sb, links: sb.links.filter((_, j) => j !== i) }
}

export function moveDevice(sb: Sandbox, id: string, x: number, y: number): Sandbox {
  return {
    ...sb,
    devices: sb.devices.map((d) => (d.id === id ? { ...d, x, y } : d)),
  }
}
