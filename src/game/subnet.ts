// Random subnetting questions for the Subnet Arcade. Every answer is computed, never typed by hand.
import { t } from '../i18n'

export interface SubnetQ {
  prompt: string
  answer: string
  accept: string[]
  keypad: 'numeric' | 'decimal'
}

const rnd = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1))
const toIp = (n: number) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.')
const maskOf = (p: number) => (p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0)

function randomHost() {
  // Private-looking addresses so the numbers feel familiar.
  const first = [10, 172, 192][rnd(0, 2)]
  const second = first === 172 ? rnd(16, 31) : first === 192 ? 168 : rnd(0, 255)
  return ((first << 24) | (second << 16) | (rnd(0, 255) << 8) | rnd(1, 254)) >>> 0
}

const makers: (() => SubnetQ)[] = [
  () => {
    const p = rnd(20, 30)
    const a = String(2 ** (32 - p) - 2)
    return { prompt: t('Usable hosts in a /{p}?', { p }), answer: a, accept: [a], keypad: 'numeric' }
  },
  () => {
    const p = rnd(17, 30)
    const a = toIp(maskOf(p))
    return { prompt: t('Dotted mask for /{p}?', { p }), answer: a, accept: [a], keypad: 'decimal' }
  },
  () => {
    const p = rnd(22, 30)
    const ip = randomHost()
    const a = toIp((ip & maskOf(p)) >>> 0)
    return { prompt: t('Network address of {ip}?', { ip: `${toIp(ip)}/${p}` }), answer: a, accept: [a], keypad: 'decimal' }
  },
  () => {
    const p = rnd(22, 30)
    const ip = randomHost()
    const a = toIp(((ip & maskOf(p)) | (~maskOf(p) >>> 0)) >>> 0)
    return { prompt: t('Broadcast address of {ip}?', { ip: `${toIp(ip)}/${p}` }), answer: a, accept: [a], keypad: 'decimal' }
  },
  () => {
    const hosts = rnd(3, 1000)
    let p = 30
    while (2 ** (32 - p) - 2 < hosts) p--
    return { prompt: t('Smallest prefix that fits {hosts} hosts?', { hosts }), answer: `/${p}`, accept: [`/${p}`, String(p)], keypad: 'numeric' }
  },
  () => {
    const p = rnd(16, 26)
    const q = rnd(p + 1, Math.min(p + 6, 30))
    const a = String(2 ** (q - p))
    return { prompt: t('How many /{q} subnets fit in a /{p}?', { q, p }), answer: a, accept: [a], keypad: 'numeric' }
  },
]

export function nextQuestion(): SubnetQ {
  return makers[rnd(0, makers.length - 1)]()
}
