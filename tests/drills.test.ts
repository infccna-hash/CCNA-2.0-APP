import './setup'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BOARD_SIZE, DECKS, dealBoard } from '../src/game/drills'
import { decodeSave, encodeSave, fresh, game, mergeSaves, type Save } from '../src/game/store'

const table = (id: string) => Object.fromEntries(DECKS.find((d) => d.id === id)!.facts.map((x) => [x.ask, x.answer]))

test('speed drills: port numbers are pinned', () => {
  assert.deepEqual(table('ports'), {
    'FTP data': '20',
    'FTP control': '21',
    'SSH, SCP, SFTP': '22',
    Telnet: '23',
    SMTP: '25',
    'TACACS+': '49',
    DNS: '53',
    'DHCP server': '67',
    'DHCP client': '68',
    TFTP: '69',
    HTTP: '80',
    POP3: '110',
    NTP: '123',
    IMAP: '143',
    'SNMP polling': '161',
    'SNMP traps': '162',
    HTTPS: '443',
    Syslog: '514',
    'RADIUS authentication': '1812',
    'RADIUS accounting': '1813',
    'CAPWAP control': '5246',
    'CAPWAP data': '5247',
  })
})

test('speed drills: administrative distances are pinned, most trusted first', () => {
  assert.deepEqual(Object.entries(table('ad')), [
    ['Connected', '0'],
    ['Static', '1'],
    ['eBGP', '20'],
    ['EIGRP (internal)', '90'],
    ['OSPF', '110'],
    ['IS-IS', '115'],
    ['RIP', '120'],
    ['EIGRP (external)', '170'],
    ['iBGP', '200'],
    ['Never trusted', '255'],
  ])
})

test('speed drills: OSPF and STP values follow their own rules', () => {
  const o = table('ospf')
  const n = (s: string) => parseInt(s.replace(/,/g, ''), 10)
  assert.equal(o['Hello timer, Ethernet'], '10 s')
  assert.equal(o['Hello timer, NBMA'], '30 s')
  assert.equal(n(o['Dead timer, Ethernet']), 4 * 10)
  assert.equal(n(o['Dead timer, NBMA']), 4 * 30)
  assert.equal(o['Administrative distance'], table('ad').OSPF)
  assert.equal(o['IP protocol number'], '89')
  assert.equal(o['All OSPF routers'], '224.0.0.5')
  assert.equal(o['DR and BDR only'], '224.0.0.6')

  const s = table('stp')
  const speeds = ['10 Mbps', '100 Mbps', '1 Gbps', '10 Gbps']
  assert.deepEqual(speeds.map((x) => s[`${x}, short cost`]), ['100', '19', '4', '2'])
  assert.deepEqual(speeds.map((x) => n(s[`${x}, long cost`])), [10, 100, 1000, 10000].map((mbps) => 20_000_000 / mbps))
  const [hello, delay, age] = [n(s['Hello timer']), n(s['Forward delay']), n(s['Max age'])]
  assert.deepEqual([hello, delay, age], [2, 15, 20])
  assert.equal(n(s['Listening + learning']), 2 * delay)
  assert.equal(n(s['Slowest 802.1D recovery']), age + 2 * delay)
  assert.equal(n(s['RSTP neighbor lost after']), 3 * hello)
  assert.equal(n(s['Default bridge priority']) % n(s['Bridge priority step']), 0)
  assert.equal(n(s['Default priority in VLAN 1']), n(s['Default bridge priority']) + 1)
})

test('speed drills: every board has exactly one right pairing and is never already lined up', () => {
  for (const deck of DECKS) {
    let queue: number[] = []
    let again: number[] = []
    for (let n = 0; n < 500; n++) {
      const b = dealBoard(deck, queue, again)
      assert.equal(b.left.length, BOARD_SIZE)
      assert.deepEqual([...b.left].sort(), [...b.right].sort())
      assert.notDeepEqual(b.left, b.right)
      assert.equal(new Set(b.left.map((i) => deck.facts[i].answer)).size, BOARD_SIZE)
      assert.equal(new Set(b.left.map((i) => deck.facts[i].ask)).size, BOARD_SIZE)
      queue = b.queue
      again = n % 3 === 0 ? b.left.slice(0, 2) : []
    }
  }
})

test('speed drills: a clean run shows every fact before any repeats', () => {
  for (const deck of DECKS)
    for (let t = 0; t < 200; t++) {
      const seen: number[] = []
      let queue: number[] = []
      while (new Set(seen).size < deck.facts.length) {
        const b = dealBoard(deck, queue)
        const old = b.left.filter((i) => seen.includes(i))
        // A repeat is only allowed to fill up a board that the unseen facts cannot fill.
        if (old.length) {
          const unseen = deck.facts.map((_, i) => i).filter((i) => !seen.includes(i))
          const fits = new Set(unseen.map((i) => deck.facts[i].answer)).size
          assert.ok(fits < BOARD_SIZE, `${deck.id} repeated a fact with ${fits} still unseen`)
        }
        seen.push(...b.left)
        queue = b.queue
      }
    }
})

test('speed drills: mixed-up facts come straight back', () => {
  for (const deck of DECKS) {
    const a = dealBoard(deck)
    const b = dealBoard(deck, a.queue, a.left.slice(0, 2))
    a.left.slice(0, 2).forEach((i) => assert.ok(b.left.includes(i)))
  }
})

test('speed drills: best scores are kept per drill, only go up, and survive codes and merges', () => {
  game.reset()
  game.setDrillBest('ports', 14)
  game.setDrillBest('ports', 9)
  game.setDrillBest('ad', 5)
  assert.deepEqual(game.get().drillBest, { ports: 14, ad: 5 })
  const back = decodeSave(encodeSave(game.get())) as Save
  assert.deepEqual(back.drillBest, { ports: 14, ad: 5 })
  assert.deepEqual(mergeSaves(back, { ...fresh(), drillBest: { ad: 8, stp: 3 } }).drillBest, { ports: 14, ad: 8, stp: 3 })
  const old = { ...fresh(), drillBest: undefined } as unknown as Save // a save from before the drills existed
  assert.deepEqual(mergeSaves(old, back).drillBest, back.drillBest)
  assert.deepEqual(mergeSaves(back, old).drillBest, back.drillBest)
})
