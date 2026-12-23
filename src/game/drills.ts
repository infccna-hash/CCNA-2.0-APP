// Speed drills: tables that simply have to be memorized, played as four-pair matching boards.

import { t } from '../i18n'

export interface Fact {
  ask: string
  answer: string
  hook: string // a way to remember it, shown on the study sheet and after a mix-up
}

export interface Deck {
  id: string
  title: string
  about: string
  heads: [string, string]
  note?: string
  facts: Fact[]
}

const f = (ask: string, answer: string, hook: string): Fact => ({ ask, answer, hook })

export const DECKS: Deck[] = [
  {
    id: 'ports',
    title: t('Port Rush'),
    about: t('Which service listens on which port'),
    heads: [t('Service'), t('Port')],
    facts: [
      f(t('FTP data'), '20', t('TCP. Data comes just before control: 20, then 21.')),
      f(t('FTP control'), '21', t('TCP. The login and commands use 21, the files use 20.')),
      f(t('SSH, SCP, SFTP'), '22', t('TCP. All three run over SSH, so they share one port.')),
      f(t('Telnet'), '23', t('TCP. Right after SSH, and the one to avoid: it is clear text.')),
      f(t('SMTP'), '25', t('TCP. Sending mail: 25 for a December 25th card.')),
      f(t('TACACS+'), '49', t('TCP. Cisco AAA. The only one here in the 40s.')),
      f(t('DNS'), '53', t('UDP for normal lookups, TCP for zone transfers and big answers.')),
      f(t('DHCP server'), '67', t('UDP. The server comes first: server 67, client 68.')),
      f(t('DHCP client'), '68', t('UDP. One above the server.')),
      f(t('TFTP'), '69', t('UDP. Right after the DHCP pair: 67, 68, 69. No login.')),
      f(t('HTTP'), '80', t('TCP. The plain web. HTTPS is the one with the lock, 443.')),
      f(t('POP3'), '110', t('TCP. Reads mail. POP3 is the older one, so the lower number: 110, then IMAP 143.')),
      f(t('NTP'), '123', t('UDP. Clocks count: 1, 2, 3.')),
      f(t('IMAP'), '143', t('TCP. Reads mail and leaves it on the server. Ends in 43, like HTTPS.')),
      f(t('SNMP polling'), '161', t('UDP. The manager asks the agent on 161.')),
      f(t('SNMP traps'), '162', t('UDP. The agent shouts back on the next port up.')),
      f(t('HTTPS'), '443', t('TCP. The web with TLS.')),
      f(t('Syslog'), '514', t('UDP. Logs go out on 514.')),
      f(t('RADIUS authentication'), '1812', t('UDP. Log in first (1812), get counted second (1813).')),
      f(t('RADIUS accounting'), '1813', t('UDP. One above authentication.')),
      f(t('CAPWAP control'), '5246', t('UDP. AP to WLC. Control first, data next.')),
      f(t('CAPWAP data'), '5247', t('UDP. One above control.')),
    ],
  },
  {
    id: 'ad',
    title: t('Trust Issues'),
    about: t('Default administrative distances'),
    heads: [t('Route source'), t('AD')],
    note: t('Lower means more trusted. Cisco defaults.'),
    facts: [
      f(t('Connected'), '0', t('Zero doubt: the network is on the router itself.')),
      f(t('Static'), '1', t('You typed it yourself, so it is number 1.')),
      f(t('eBGP'), '20', t('External is 20. Internal adds a zero: 200.')),
      f(t('EIGRP (internal)'), '90', t('The most trusted protocol inside your network, and the only one under 100.')),
      f(t('OSPF'), '110', t('OSPF 110, RIP 120, and IS-IS halfway at 115.')),
      f(t('IS-IS'), '115', t('Halfway between OSPF 110 and RIP 120.')),
      f(t('RIP'), '120', t('The oldest, so trusted least of the three: 110, 115, 120.')),
      f(t('EIGRP (external)'), '170', t('Brought in from outside EIGRP: 90 + 80.')),
      f(t('iBGP'), '200', t('eBGP with a zero added: 20 becomes 200.')),
      f(t('Never trusted'), '255', t('The highest 8-bit number. The route is never installed.')),
    ],
  },
  {
    id: 'ospf',
    title: t('Hello, Neighbor'),
    about: t('OSPF timers, addresses and defaults'),
    heads: [t('OSPF'), t('Value')],
    note: t('Dead is always 4 × hello. Cost is the reference bandwidth ÷ link bandwidth, never below 1.'),
    facts: [
      f(t('Hello timer, Ethernet'), '10 s', t('Broadcast and point-to-point links say hello every 10 seconds.')),
      f(t('Dead timer, Ethernet'), '40 s', t('4 × the 10-second hello.')),
      f(t('Hello timer, NBMA'), '30 s', t('Non-broadcast links are slower: 30 instead of 10.')),
      f(t('Dead timer, NBMA'), '120 s', t('4 × the 30-second hello.')),
      f(t('LSA refresh'), '30 min', t('Refreshed at half of its 60-minute life.')),
      f(t('LSA max age'), '60 min', t('Dropped after an hour without a refresh.')),
      f(t('Reference bandwidth'), '100 Mbps', t('From the Fast Ethernet days, which is why faster links all cost 1.')),
      f(t('Cost of a 10 Mbps link'), '10', t('100 ÷ 10.')),
      f(t('Cost of a 1 Gbps link'), '1', t('100 ÷ 1000 is under 1, so it is raised to 1.')),
      f(t('Default DR priority'), '1', t('Highest priority becomes DR. Everyone starts at 1.')),
      f(t('Never DR: priority'), '0', t('Zero means zero chance.')),
      f(t('Backbone area'), '0', t('Every other area connects to area 0.')),
      f(t('Administrative distance'), '110', t('Between EIGRP 90 and RIP 120.')),
      f(t('IP protocol number'), '89', t('OSPF rides directly on IP. No TCP, no UDP, no port.')),
      f(t('All OSPF routers'), '224.0.0.5', t('5 for all, 6 for the DR and BDR.')),
      f(t('DR and BDR only'), '224.0.0.6', t('One above the all-routers address.')),
      f(t('All OSPFv3 routers'), 'ff02::5', t('Same final 5 as 224.0.0.5.')),
      f(t('OSPFv3 DR and BDR only'), 'ff02::6', t('Same final 6 as 224.0.0.6.')),
    ],
  },
  {
    id: 'stp',
    title: t('Root Access'),
    about: t('Spanning tree costs, timers and priorities'),
    heads: [t('Spanning tree'), t('Value')],
    note: t('Short costs are the classic Cisco default. Long costs: start at 2,000,000 and drop a zero each time the speed goes up ten times.'),
    facts: [
      f(t('10 Mbps, short cost'), '100', t('Slowest to fastest: 100, 19, 4, 2.')),
      f(t('100 Mbps, short cost'), '19', t('Slowest to fastest: 100, 19, 4, 2.')),
      f(t('1 Gbps, short cost'), '4', t('Slowest to fastest: 100, 19, 4, 2.')),
      f(t('10 Gbps, short cost'), '2', t('Slowest to fastest: 100, 19, 4, 2.')),
      f(t('10 Mbps, long cost'), '2,000,000', t('Start at 2 million, then drop a zero per step.')),
      f(t('100 Mbps, long cost'), '200,000', t('Ten times faster than 10 Mbps, so one zero less.')),
      f(t('1 Gbps, long cost'), '20,000', t('Two steps up from 10 Mbps, so two zeros less.')),
      f(t('10 Gbps, long cost'), '2,000', t('Three steps up from 10 Mbps, so three zeros less.')),
      f(t('Hello timer'), '2 s', t('The root sends a BPDU every 2 seconds.')),
      f(t('Forward delay'), '15 s', t('Spent twice: 15 listening + 15 learning = 30.')),
      f(t('Max age'), '20 s', t('10 hellos of 2 seconds.')),
      f(t('Listening + learning'), '30 s', t('Two forward delays. PortFast skips them.')),
      f(t('Slowest 802.1D recovery'), '50 s', t('Max age 20 + forward delay 15 + 15.')),
      f(t('RSTP neighbor lost after'), '6 s', t('3 missed hellos of 2 seconds.')),
      f(t('Default bridge priority'), '32768', t('Half of 65536, the middle of the range.')),
      f(t('Bridge priority step'), '4096', t('The VLAN ID takes 12 bits, and 2 to the 12th is 4096.')),
      f(t('Default priority in VLAN 1'), '32769', t('Priority 32768 + VLAN ID 1.')),
      f(t('Default port priority'), '128', t('Half of 256, the middle of the range.')),
    ],
  },
]

export const BOARD_SIZE = 4

export interface DrillBoard {
  left: number[] // indexes into deck.facts, in display order
  right: number[]
  queue: number[] // facts still to come, in order
}

function shuffled(items: number[]) {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Deal the next board. Every fact comes up once before any repeats, except the ones in `again`
 * (mixed up on the last board), which come straight back. Two facts with the same answer never
 * share a board, so there is always exactly one right pairing.
 */
export function dealBoard(deck: Deck, queue: number[] = [], again: number[] = []): DrillBoard {
  const first = [...again, ...queue.filter((i) => !again.includes(i))]
  const rest = shuffled(deck.facts.map((_, i) => i).filter((i) => !first.includes(i)))
  const picked: number[] = []
  for (const i of [...first, ...rest]) {
    if (picked.length === BOARD_SIZE) break
    if (!picked.some((p) => deck.facts[p].answer === deck.facts[i].answer)) picked.push(i)
  }
  // Only open a new pass through the deck once the old one can no longer fill a board.
  const refill = picked.some((i) => rest.includes(i)) || first.length === 0
  const left = shuffled(picked)
  let right = shuffled(picked)
  while (right.every((v, i) => v === left[i])) right = shuffled(picked)
  return { left, right, queue: (refill ? [...first, ...rest] : first).filter((i) => !picked.includes(i)) }
}
