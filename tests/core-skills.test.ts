import './setup'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { districts } from '../src/content'
import { cliLesson, dtpLesson, packetLesson, switchingLesson, vlsmLesson } from '../src/content/core-skills'
import { lenMask, parseIp } from '../src/game/sandbox/model'

// The five core-skill missions: where they sit on the map, and that their answers are right.

const ids = (i: number) => districts[i].lessons.map((l) => l.id)

test('core skills: each mission sits where it fits on the map', () => {
  assert.deepEqual(ids(0).slice(3, 8), ['u2-pins', 'u2-cli', 'u3-ipv4', 'u4-subnet', 'u4-vlsm'])
  assert.deepEqual(ids(1).slice(0, 4), ['m0-switching', 'm1-vlans', 'm2-trunks', 'm2-dtp'])
  assert.deepEqual(ids(2).slice(0, 4), ['h1-table', 'h2-choose', 'h0-packet', 'h3-static'])
  assert.deepEqual(
    [cliLesson, switchingLesson, vlsmLesson, dtpLesson, packetLesson].map((l) => l.challenges.length),
    [8, 7, 7, 6, 7],
  )
})

test('core skills: VLSM answers match the math', () => {
  const hosts = (len: number) => 2 ** (32 - len) - 2
  // smallest prefix that fits n hosts
  const fit = (n: number) => {
    for (let len = 30; len >= 1; len--) if (hosts(len) >= n) return len
    return 0
  }
  const sprints = vlsmLesson.challenges.filter((c) => c.type === 'sprint')
  assert.equal(fit(100), 25)
  assert.equal(fit(50), 26)
  assert.equal(fit(20), 27)
  assert.deepEqual(sprints.slice(0, 3).map((c) => (c.type === 'sprint' ? c.accept[0] : '')), ['25', '26', '27'])
  assert.equal(sprints[3].type === 'sprint' && sprints[3].accept[0], '10.0.0.64')
  // The carved /24: each subnet is aligned to its size and starts right after the previous one ends.
  const match = vlsmLesson.challenges.find((c) => c.type === 'match')!
  assert.equal(match.type, 'match')
  let next = parseIp('192.168.1.0')!
  for (const [, cidr] of match.type === 'match' ? match.pairs : []) {
    const [addr, len] = cidr.split('/')
    const a = parseIp(addr)!
    assert.equal(a, next, `${cidr} should start at the next free address`)
    assert.equal((a & lenMask(Number(len))) >>> 0, a, `${cidr} is not aligned`)
    next = a + 2 ** (32 - Number(len))
  }
  assert.equal(next, parseIp('192.168.1.228'))
})

test('core skills: DTP outcomes follow the rule "someone has to ask"', () => {
  const m = dtpLesson.challenges[0]
  assert.equal(m.type, 'match')
  assert.deepEqual(m.type === 'match' && m.pairs.map(([a, b]) => [a, b.split(' ')[0]]), [
    ['auto + auto', 'Access'],
    ['auto + desirable', 'Trunk'],
    ['desirable + desirable', 'Trunk'],
  ])
})

test('core skills: terminal tasks accept the full command and the usual short form', () => {
  const term = [cliLesson, switchingLesson, dtpLesson].flatMap((l) => l.challenges).filter((c) => c.type === 'terminal')
  const accepts = term.map((c) => (c.type === 'terminal' ? c.accept : []))
  assert.deepEqual(
    accepts.map((a) => a[0]),
    ['enable', 'copy running-config startup-config', 'show mac address-table', 'show vtp status'],
  )
  assert.ok(accepts[0].includes('en') && accepts[1].includes('copy run start') && accepts[1].includes('wr'))
  assert.ok(accepts[2].includes('sh mac address-table') && accepts[3].includes('sh vtp status'))
})

test('volume 2 missions: placement on the map', () => {
  assert.deepEqual(ids(0).slice(10, 15), ['u7-wireless', 'u7-wlan-security', 'u8-virtual', 'u8-architecture', 'u9-clients'])
  assert.deepEqual(ids(3).slice(0, 2), ['c0-security', 'c1-access'])
  assert.deepEqual(ids(3).slice(5, 9), ['c5-dns', 'c5-ntp', 'c5-qos', 'c6-vpn'])
})

test('volume 2 missions: key facts are pinned', () => {
  const all = districts.flatMap((d) => d.lessons)
  const q = (id: string, prompt: string) => {
    const c = all.find((l) => l.id === id)!.challenges.find((x) => x.prompt.startsWith(prompt))!
    assert.ok(c, `${id}: ${prompt}`)
    return c
  }
  const mcqAnswer = (c: ReturnType<typeof q>) => (c.type === 'mcq' ? c.options[c.answer] : '')
  assert.equal(mcqAnswer(q('c5-ntp', 'Which transport and port')), 'UDP 123')
  assert.equal(mcqAnswer(q('c5-ntp', 'R1 syncs to a server that is stratum 2')), '3')
  assert.equal(mcqAnswer(q('c5-qos', 'Which DSCP marking')), 'EF (46)')
  assert.equal(mcqAnswer(q('u8-architecture', 'An office has one internet link to each')), 'Multihomed')
  assert.equal(mcqAnswer(q('u7-wlan-security', 'Which EAP method needs a certificate')), 'EAP-TLS')
  const wpa = q('u7-wlan-security', 'Match each WPA version')
  assert.deepEqual(wpa.type === 'match' && wpa.pairs, [
    ['WPA', 'TKIP'],
    ['WPA2', 'CCMP (AES)'],
    ['WPA3', 'GCMP'],
  ])
  assert.equal(mcqAnswer(q('c0-security', 'Which pair counts as multi-factor')), 'A password and a code from a phone app')
})
