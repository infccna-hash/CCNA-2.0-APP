// Copper Ethernet standards and the boards for the Cable Match drill.

export interface CopperStandard {
  speed: string
  name: string
  ieee: string
  informal: string
  letters: string // what follows 802.3, the only part that has to be memorized
  hook: string // the word that carries the letters in the memory trick
}

/** Slowest to fastest, the order the memory trick follows. */
export const COPPER: CopperStandard[] = [
  { speed: '10 Mbps', name: 'Ethernet', ieee: '802.3i', informal: '10BASE-T', letters: 'i', hook: 'I' },
  { speed: '100 Mbps', name: 'Fast Ethernet', ieee: '802.3u', informal: '100BASE-T', letters: 'u', hook: 'U' },
  { speed: '1 Gbps', name: 'Gigabit Ethernet', ieee: '802.3ab', informal: '1000BASE-T', letters: 'ab', hook: 'ABducted' },
  { speed: '10 Gbps', name: '10 Gig Ethernet', ieee: '802.3an', informal: '10GBASE-T', letters: 'an', hook: 'AN' },
]

/** Every copper standard in the table has the same maximum length. */
export const COPPER_LENGTH = '100 m'

export type Column = 'speed' | 'name' | 'ieee' | 'informal'

// The IEEE letters are the hard part, so they appear in most of the boards.
const COLUMNS: [Column, Column][] = [
  ['speed', 'ieee'],
  ['name', 'ieee'],
  ['speed', 'informal'],
  ['informal', 'ieee'],
  ['name', 'speed'],
]

export interface MatchBoard {
  columns: [Column, Column]
  left: number[] // indexes into COPPER, in display order
  right: number[]
}

function shuffled(n: number) {
  const a = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Board number n of a run. The column pairs rotate; both sides are shuffled and never line up row for row. */
export function matchBoard(n: number): MatchBoard {
  const left = shuffled(COPPER.length)
  let right = shuffled(COPPER.length)
  while (right.every((v, i) => v === left[i])) right = shuffled(COPPER.length)
  return { columns: COLUMNS[n % COLUMNS.length], left, right }
}
