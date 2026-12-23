import './setup'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type Mode, run } from '../src/game/sandbox/cli'
import { metGoals } from '../src/game/sandbox/goals'
import { type Kind, type Sandbox, emptySandbox, parseIp } from '../src/game/sandbox/model'
import { computeOspf, ping, routeTable } from '../src/game/sandbox/net'
import { addDevice, connect, removeDevice } from '../src/game/sandbox/ops'
import { fresh, mergeSaves } from '../src/game/store'

// Free-build sandbox. Every expectation is a literal: what a real network (and IOS) would do.

/** A small test bench: build devices by name, cable them, type commands, read the output. */
function bench(devices: [string, Kind][], cables: [string, string][]) {
  let sb: Sandbox = emptySandbox()
  const id: Record<string, string> = {}
  for (const [name, kind] of devices) {
    const r = addDevice(sb, kind, 0, 0)
    sb = r.sb
    id[name] = r.id!
  }
  for (const [a, b] of cables) {
    const r = connect(sb, id[a], id[b])
    assert.equal(r.error, undefined)
    sb = r.sb
  }
  const modes: Record<string, Mode> = {}
  return {
    id,
    get sb() {
      return sb
    },
    set sb(v: Sandbox) {
      sb = v
    },
    /** Type lines on a device; returns all output text joined. */
    cli(name: string, ...lines: string[]) {
      let out = ''
      for (const l of lines) {
        const r = run(sb, id[name], modes[name] ?? { m: 'exec' }, l)
        sb = r.sb
        modes[name] = r.mode
        out += r.out.map((o) => o.text).join('\n') + '\n'
      }
      return out
    },
    ping: (from: string, ip: string) => ping(sb, id[from], parseIp(ip)!).ok,
  }
}

const ip = (s: string) => parseIp(s)!

test('cables take the first free port of each device', () => {
  const b = bench(
    [
      ['R1', 'router'],
      ['SW1', 'switch'],
      ['PC1', 'pc'],
    ],
    [
      ['PC1', 'SW1'],
      ['SW1', 'R1'],
    ],
  )
  assert.deepEqual(b.sb.links, [
    {
      a: { dev: 'd3', port: 'fastethernet0' },
      b: { dev: 'd2', port: 'fastethernet0/1' },
    },
    {
      a: { dev: 'd2', port: 'fastethernet0/2' },
      b: { dev: 'd1', port: 'gigabitethernet0/0' },
    },
  ])
  assert.equal(connect(b.sb, b.id.PC1, b.id.R1).error, 'PC1 has no free port left.')
  assert.equal(connect(b.sb, b.id.R1, b.id.SW1).error, 'R1 and SW1 are already cabled.')
  const gone = removeDevice(b.sb, b.id.SW1)
  assert.equal(gone.links.length, 0)
  assert.equal(gone.devices.length, 2)
})

test('two PCs on one switch ping; a different VLAN cuts them apart', () => {
  const b = bench(
    [
      ['SW1', 'switch'],
      ['PC1', 'pc'],
      ['PC2', 'pc'],
    ],
    [
      ['PC1', 'SW1'],
      ['PC2', 'SW1'],
    ],
  )
  b.cli('PC1', 'ip 192.168.1.10 255.255.255.0')
  b.cli('PC2', 'ip 192.168.1.11/24')
  assert.equal(b.ping('PC1', '192.168.1.11'), true)
  assert.match(b.cli('PC1', 'ping 192.168.1.11'), /Reply from 192\.168\.1\.11: bytes=32 time<1ms TTL=128/)
  assert.deepEqual(metGoals(b.sb), ['b-lan'])
  assert.match(b.cli('SW1', 'conf t', 'int fa0/2', 'switchport access vlan 20'), /% Access VLAN does not exist\. Creating vlan 20/)
  assert.equal(b.ping('PC1', '192.168.1.11'), false)
  assert.match(b.cli('PC1', 'ping 192.168.1.11'), /Request timed out\.[\s\S]*Lost = 4 \(100% loss\)/)
  assert.deepEqual(metGoals(b.sb), [])
})

test('router ports start shut down, and a PC needs a gateway to leave its subnet', () => {
  const b = bench(
    [
      ['R1', 'router'],
      ['PC1', 'pc'],
      ['PC2', 'pc'],
    ],
    [
      ['PC1', 'R1'],
      ['PC2', 'R1'],
    ],
  )
  b.cli('PC1', 'ip 10.1.0.10 255.255.255.0')
  b.cli('PC2', 'ip 10.2.0.10 255.255.255.0 10.2.0.1')
  b.cli('R1', 'conf t', 'int g0/0', 'ip add 10.1.0.1 255.255.255.0', 'int g0/1', 'ip add 10.2.0.1 255.255.255.0')
  assert.match(b.cli('R1', 'do show ip int brief'), /GigabitEthernet0\/0 +10\.1\.0\.1 +YES manual administratively down down/)
  assert.equal(b.ping('PC2', '10.1.0.10'), false)
  assert.match(b.cli('R1', 'int g0/0', 'no shut', 'int g0/1', 'no shut'), /%LINK-3-UPDOWN: Interface GigabitEthernet0\/1, changed state to up/)
  assert.equal(b.ping('PC2', '10.1.0.1'), true) // the router answers
  assert.equal(b.ping('PC2', '10.1.0.10'), false) // but PC1 has no gateway for the reply
  b.cli('PC1', 'ip 10.1.0.10 255.255.255.0 10.1.0.1')
  assert.match(b.cli('PC2', 'ping 10.1.0.10'), /TTL=127/)
  assert.deepEqual(metGoals(b.sb), ['b-routed'])
})

test('router on a stick: subinterfaces, trunk, allowed VLAN list', () => {
  const b = bench(
    [
      ['R1', 'router'],
      ['SW1', 'switch'],
      ['PC1', 'pc'],
      ['PC2', 'pc'],
    ],
    [
      ['PC1', 'SW1'],
      ['PC2', 'SW1'],
      ['SW1', 'R1'],
    ],
  )
  b.cli('PC1', 'ip 192.168.10.10 255.255.255.0 192.168.10.1')
  b.cli('PC2', 'ip 192.168.20.10 255.255.255.0 192.168.20.1')
  b.cli('SW1', 'conf t', 'int fa0/1', 'sw acc vlan 10', 'int fa0/2', 'sw acc vlan 20', 'int fa0/3', 'sw mode trunk')
  const out = b.cli('R1', 'conf t', 'int g0/0', 'no shut', 'int g0/0.10', 'enc dot 10', 'ip add 192.168.10.1 255.255.255.0', 'int g0/0.20')
  assert.match(out, /changed state to up/)
  assert.match(b.cli('R1', 'ip address 192.168.20.1 255.255.255.0'), /^\n$/) // accepted silently, like IOS
  assert.equal(b.ping('PC1', '192.168.20.10'), false) // no encapsulation on .20 yet
  b.cli('R1', 'encapsulation dot1q 20')
  assert.equal(b.ping('PC1', '192.168.20.10'), true)
  assert.deepEqual(metGoals(b.sb), ['b-routed', 'b-roas'])
  b.cli('SW1', 'switchport trunk allowed vlan 10')
  assert.equal(b.ping('PC1', '192.168.20.10'), false)
  assert.equal(b.ping('PC1', '192.168.10.1'), true)
  b.cli('SW1', 'switchport trunk allowed vlan add 20')
  assert.equal(b.ping('PC1', '192.168.20.10'), true)
  assert.match(
    b.cli('R1', 'end', 'show running-config'),
    /interface GigabitEthernet0\/0\.20\n encapsulation dot1Q 20\n ip address 192\.168\.20\.1 255\.255\.255\.0/,
  )
})

/** Three routers in a row with a PC at each end: 10.1.1.0/24 - R1 - 10.12.0.0/30 - R2 - 10.23.0.0/30 - R3 - 10.3.3.0/24 */
function line() {
  const b = bench(
    [
      ['R1', 'router'],
      ['R2', 'router'],
      ['R3', 'router'],
      ['PC1', 'pc'],
      ['PC2', 'pc'],
    ],
    [
      ['PC1', 'R1'],
      ['R1', 'R2'],
      ['R2', 'R3'],
      ['R3', 'PC2'],
    ],
  )
  b.cli('PC1', 'ip 10.1.1.10/24 10.1.1.1')
  b.cli('PC2', 'ip 10.3.3.10/24 10.3.3.1')
  b.cli('R1', 'conf t', 'int g0/0', 'ip add 10.1.1.1 255.255.255.0', 'no sh', 'int g0/1', 'ip add 10.12.0.1 255.255.255.252', 'no sh', 'end')
  b.cli('R2', 'conf t', 'int g0/0', 'ip add 10.12.0.2 255.255.255.252', 'no sh', 'int g0/1', 'ip add 10.23.0.1 255.255.255.252', 'no sh', 'end')
  b.cli('R3', 'conf t', 'int g0/0', 'ip add 10.23.0.2 255.255.255.252', 'no sh', 'int g0/1', 'ip add 10.3.3.1 255.255.255.0', 'no sh', 'end')
  return b
}

test('static routes: the reply needs a way back too', () => {
  const b = line()
  assert.match(b.cli('PC1', 'ping 10.3.3.10'), /Reply from 10\.1\.1\.1: Destination host unreachable\./)
  b.cli('R1', 'conf t', 'ip route 0.0.0.0 0.0.0.0 10.12.0.2', 'end')
  b.cli('R2', 'conf t', 'ip route 10.1.1.0 255.255.255.0 10.12.0.1', 'ip route 10.3.3.0 255.255.255.0 10.23.0.2')
  assert.match(b.cli('PC1', 'ping 10.3.3.10'), /Request timed out\./) // R3 has no route back to 10.1.1.0
  b.cli('R3', 'conf t', 'ip route 0.0.0.0 0.0.0.0 10.23.0.1', 'end')
  assert.match(b.cli('PC1', 'ping 10.3.3.10'), /Reply from 10\.3\.3\.10: bytes=32 time<1ms TTL=125/)
  assert.match(
    b.cli('PC1', 'tracert 10.3.3.10'),
    /1 +<1 ms +<1 ms +<1 ms +10\.1\.1\.1\n +2 +<1 ms +<1 ms +<1 ms +10\.12\.0\.2\n +3 +<1 ms +<1 ms +<1 ms +10\.23\.0\.2\n +4 +<1 ms +<1 ms +<1 ms +10\.3\.3\.10/,
  )
  assert.match(
    b.cli('R3', 'show ip route'),
    /Gateway of last resort is 10\.23\.0\.1 to network 0\.0\.0\.0\n\nS\* +0\.0\.0\.0\/0 \[1\/0\] via 10\.23\.0\.1/,
  )
  assert.deepEqual(metGoals(b.sb), ['b-routed', 'b-static'])
  assert.equal(b.cli('R1', 'conf t', 'ip route 10.3.3.1 255.255.255.0 10.12.0.2').split('\n').at(-2), '%Inconsistent address and mask')
  assert.match(b.cli('R1', 'show ip route'), /belongs in another mode \(you are in R1\(config\)#\)/) // show needs do in config mode
})

test('OSPF: areas must match, then routes are learned with AD 110 and beat a floating static', () => {
  const b = line()
  b.cli('R1', 'conf t', 'router ospf 1', 'network 10.0.0.0 0.255.255.255 area 0', 'passive-interface g0/0', 'end')
  b.cli('R2', 'conf t', 'router ospf 1', 'network 10.12.0.0 0.0.0.3 area 0', 'network 10.23.0.0 0.0.0.3 area 1')
  b.cli('R3', 'conf t', 'int g0/0', 'ip ospf 1 area 0', 'int g0/1', 'ip ospf 1 area 0')
  assert.equal(computeOspf(b.sb).neighbors.get(b.id.R2)!.length, 1) // area 1 vs area 0 toward R3: no adjacency
  assert.equal(b.ping('PC1', '10.3.3.10'), false)
  b.cli('R2', 'no network 10.23.0.0 0.0.0.3 area 1', 'network 10.23.0.0 0.0.0.3 area 0', 'end')
  const nbr = b.cli('R2', 'show ip ospf neighbor')
  assert.match(nbr, /10\.12\.0\.1 +1 +FULL\/BDR +00:00:3\d +10\.12\.0\.1 +GigabitEthernet0\/0/)
  assert.match(nbr, /10\.23\.0\.2 +1 +FULL\/DR +00:00:3\d +10\.23\.0\.2 +GigabitEthernet0\/1/)
  assert.match(b.cli('R1', 'show ip route'), /O +10\.3\.3\.0\/24 \[110\/3\] via 10\.12\.0\.2/)
  assert.equal(b.ping('PC1', '10.3.3.10'), true)
  assert.deepEqual(metGoals(b.sb), ['b-routed', 'b-ospf'])
  // A floating static (AD 200) stays out of the table while OSPF (110) has the prefix.
  b.cli('R1', 'conf t', 'ip route 10.3.3.0 255.255.255.0 10.12.0.2 200')
  const r1 = b.sb.devices.find((d) => d.name === 'R1')!
  const best = routeTable(b.sb, r1).filter((r) => r.net === ip('10.3.3.0'))
  assert.deepEqual(
    best.map((r) => [r.type, r.ad]),
    [['O', 110]],
  )
  assert.deepEqual(metGoals(b.sb), ['b-routed']) // OSPF goal needs no static routes at all
  // Router ID: the configured one wins over the highest address.
  b.cli('R1', 'router ospf 1', 'router-id 1.1.1.1', 'end')
  assert.match(b.cli('R2', 'show ip ospf neighbor'), /^1\.1\.1\.1 +1 +FULL\/BDR/m)
})

test('a switch SVI answers off-subnet only with ip default-gateway', () => {
  const b = bench(
    [
      ['R1', 'router'],
      ['SW1', 'switch'],
      ['PC1', 'pc'],
    ],
    [
      ['SW1', 'R1'],
      ['PC1', 'R1'],
    ],
  )
  b.cli('R1', 'conf t', 'int g0/0', 'ip add 192.168.1.1 255.255.255.0', 'no sh', 'int g0/1', 'ip add 192.168.9.1 255.255.255.0', 'no sh')
  b.cli('PC1', 'ip 192.168.9.10 255.255.255.0 192.168.9.1')
  assert.match(b.cli('SW1', 'conf t', 'int vlan 1', 'ip add 192.168.1.2 255.255.255.0', 'no shut'), /Interface Vlan1, changed state to up/)
  assert.equal(b.ping('PC1', '192.168.1.2'), false)
  b.cli('SW1', 'exit', 'ip default-gateway 192.168.1.1')
  assert.equal(b.ping('PC1', '192.168.1.2'), true)
  assert.ok(metGoals(b.sb).includes('b-mgmt'))
  assert.match(b.cli('SW1', 'int fa0/1', 'ip address 10.0.0.1 255.0.0.0'), /% IP addresses go on an SVI here/)
})

test('the console reads like IOS: abbreviations, prompts and errors', () => {
  const b = bench([['R1', 'router']], [])
  assert.equal(b.cli('R1', 'hostn').trim(), '% Invalid input: that command belongs in another mode (you are in R1#).') // hostname is a config command
  assert.equal(b.cli('R1', 'conf t', 'hostname').split('\n').at(-2), '% Incomplete command.')
  assert.equal(b.cli('R1', 'blah').trim(), "% Invalid input detected at '^' marker.")
  assert.match(b.cli('R1', 'ip address 1.1.1.1 255.0.0.0'), /that command belongs in another mode \(you are in R1\(config\)#\)/)
  assert.equal(b.cli('R1', 'int g0/9').trim(), "% Invalid input detected at '^' marker.")
  b.cli('R1', 'hostname EDGE', 'int g0/0.10')
  const r = run(b.sb, b.id.R1, { m: 'if', name: 'gigabitethernet0/0.10' }, 'exit')
  assert.deepEqual(r.mode, { m: 'config' })
  assert.match(b.cli('R1', 'ip address 10.0.0.0 255.255.255.0'), /Bad mask \/24 for address 10\.0\.0\.0/)
  assert.match(b.cli('R1', 'ip address 10.0.0.1 255.0.255.0'), /% Invalid input detected/) // not a real mask
  assert.match(b.cli('R1', 'do show ip interface brief'), /GigabitEthernet0\/0 +unassigned/)
})

test('PC command prompt checks what you give it', () => {
  const b = bench([['PC1', 'pc']], [])
  assert.equal(b.cli('PC1', 'ip 10.0.0.0 255.255.255.0').trim(), '10.0.0.0 is the network or broadcast address of that subnet. Pick a host address.')
  assert.equal(b.cli('PC1', 'ip 10.0.0.5/24 10.0.1.1').trim(), "The gateway 10.0.1.1 must be in the PC's own subnet (10.0.0.0/24).")
  assert.equal(b.cli('PC1', 'ip 10.0.0.5/24 10.0.0.1').trim(), 'PC1 : 10.0.0.5 255.255.255.0 gateway 10.0.0.1')
  assert.match(b.cli('PC1', 'ipconfig'), /IPv4 Address[ .]+: 10\.0\.0\.5\n +Subnet Mask[ .]+: 255\.255\.255\.0\n +Default Gateway[ .]+: 10\.0\.0\.1/)
})

test('cleared build goals survive a save merge', () => {
  const a = { ...fresh(), builds: ['b-lan'] }
  const b = { ...fresh(), builds: ['b-ospf', 'b-lan'] }
  assert.deepEqual(mergeSaves(a, b).builds, ['b-lan', 'b-ospf'])
})

// ---------- Fixes from the first playtest (e29ce25) ----------

test('output filters: | include, exclude, begin and section on show commands', () => {
  const b = line()
  b.cli('R1', 'conf t', 'router ospf 1', 'network 10.0.0.0 0.255.255.255 area 0', 'passive-interface g0/0', 'end')
  b.cli('R2', 'conf t', 'router ospf 1', 'network 10.0.0.0 0.255.255.255 area 0', 'end')
  assert.equal(b.cli('R1', 'sh run | i ospf'), 'router ospf 1\n')
  assert.equal(
    b.cli('R1', 'show running-config | section router ospf'),
    'router ospf 1\n passive-interface GigabitEthernet0/0\n network 10.0.0.0 0.255.255.255 area 0\n',
  )
  assert.equal(b.cli('R1', 'show running-config | sec passive'), 'router ospf 1\n passive-interface GigabitEthernet0/0\n')
  assert.equal(b.cli('R1', 'sh ip route | include ^O'), 'O        10.23.0.0/30 [110/2] via 10.12.0.2, 00:00:12, GigabitEthernet0/1\n')
  assert.equal(b.cli('R1', 'sh run | begin router').split('\n')[0], 'router ospf 1')
  assert.doesNotMatch(b.cli('R1', 'sh ip int brief | exclude down'), /down/)
  assert.equal(b.cli('R1', 'conf t', 'do show run | i ^hostname'), 'Enter configuration commands, one per line.  End with CNTL/Z.\nhostname R1\n')
  b.cli('R1', 'end')
  assert.equal(b.cli('R1', 'ping 10.1.1.10 | i !'), '% Output filters (| include, | exclude, | begin, | section) work on show commands.\n')
  assert.equal(b.cli('R1', 'sh run | grep ospf'), "% Invalid input detected at '^' marker.\n")
  assert.equal(b.cli('R1', 'sh run | include'), '% Incomplete command.\n')
})

test('no forms put switch ports, subinterfaces, OSPF and the gateway back to default', () => {
  const b = bench(
    [
      ['R1', 'router'],
      ['SW1', 'switch'],
      ['PC1', 'pc'],
      ['PC2', 'pc'],
    ],
    [
      ['PC1', 'SW1'],
      ['PC2', 'SW1'],
      ['SW1', 'R1'],
    ],
  )
  b.cli('PC1', 'ip 192.168.10.10 255.255.255.0 192.168.10.1')
  b.cli('PC2', 'ip 192.168.20.10 255.255.255.0 192.168.20.1')
  b.cli('SW1', 'conf t', 'int fa0/1', 'sw acc vlan 10', 'int fa0/2', 'sw acc vlan 20', 'int fa0/3', 'sw mode trunk', 'sw trunk allowed vlan 10')
  b.cli('R1', 'conf t', 'int g0/0', 'no shut', 'int g0/0.10', 'enc dot 10', 'ip add 192.168.10.1 255.255.255.0')
  b.cli('R1', 'int g0/0.20', 'enc dot 20', 'ip add 192.168.20.1 255.255.255.0')
  assert.equal(b.ping('PC1', '192.168.20.10'), false) // VLAN 20 not allowed on the trunk
  b.cli('SW1', 'no switchport trunk allowed vlan')
  assert.equal(b.ping('PC1', '192.168.20.10'), true)
  b.cli('SW1', 'no switchport mode trunk')
  assert.equal(b.ping('PC1', '192.168.10.1'), false)
  assert.doesNotMatch(b.cli('SW1', 'do sh run | sec FastEthernet0/3'), /trunk/)
  b.cli('SW1', 'switchport mode trunk', 'int fa0/2', 'no switchport access vlan')
  assert.match(b.cli('SW1', 'do sh vlan brief | i default'), /Fa0\/2/)
  b.cli('SW1', 'sw acc vlan 20')
  assert.equal(b.ping('PC1', '192.168.20.10'), true)
  b.cli('R1', 'no encapsulation dot1q')
  assert.equal(b.ping('PC1', '192.168.20.10'), false)
  assert.doesNotMatch(b.cli('R1', 'do sh run | sec 0/0.20'), /encapsulation/)
  assert.equal(b.cli('R1', 'no ip ospf 1 area 0'), '\n') // accepted even when nothing to remove
})

test('native VLAN: encapsulation dot1q N native routes the untagged VLAN', () => {
  const b = bench(
    [
      ['R1', 'router'],
      ['SW1', 'switch'],
      ['PC1', 'pc'],
    ],
    [
      ['PC1', 'SW1'],
      ['SW1', 'R1'],
    ],
  )
  b.cli('PC1', 'ip 192.168.20.10 255.255.255.0 192.168.20.1')
  b.cli('SW1', 'conf t', 'int fa0/1', 'sw acc vlan 20', 'int fa0/2', 'sw mode trunk', 'sw trunk native vlan 20')
  b.cli('R1', 'conf t', 'int g0/0', 'no shut', 'int g0/0.20', 'enc dot 20', 'ip add 192.168.20.1 255.255.255.0')
  assert.equal(b.ping('PC1', '192.168.20.1'), false) // switch sends VLAN 20 untagged, router expects a tag
  b.cli('R1', 'encapsulation dot1q 20 native')
  assert.equal(b.ping('PC1', '192.168.20.1'), true)
  assert.match(b.cli('R1', 'do sh run | sec 0/0.20'), /^ encapsulation dot1Q 20 native$/m)
  assert.equal(b.cli('R1', 'int g0/0.30', 'enc dot 30 native').trim(), '% Native VLAN is already set on GigabitEthernet0/0.20')
  b.cli('SW1', 'no switchport trunk native vlan')
  assert.equal(b.ping('PC1', '192.168.20.1'), false) // now VLAN 20 is tagged again and the router wants it untagged
})

test('a routing loop reports TTL expired in transit', () => {
  const b = line()
  b.cli('R1', 'conf t', 'ip route 8.8.8.0 255.255.255.0 10.12.0.2', 'end')
  b.cli('R2', 'conf t', 'ip route 8.8.8.0 255.255.255.0 10.12.0.1', 'ip route 10.1.1.0 255.255.255.0 10.12.0.1', 'end')
  const out = b.cli('PC1', 'ping 8.8.8.8')
  assert.match(out, /Reply from 10\.12\.0\.[12]: TTL expired in transit\./)
  assert.match(out, /Received = 4, Lost = 0/)
  assert.match(b.cli('R1', 'ping 8.8.8.8'), /&&&&&/)
  assert.equal(b.cli('PC1', 'tracert 8.8.8.8').match(/<1 ms  10\.12\.0\.[12]/g)!.length, 29) // 30 hops: R1, then R2/R1 bouncing
})

test('static routes refuse a next hop of 0.0.0.0 or the router itself', () => {
  const b = line()
  b.cli('R1', 'conf t')
  assert.equal(b.cli('R1', 'ip route 10.9.9.0 255.255.255.0 0.0.0.0').trim(), '%Invalid next hop address')
  assert.equal(b.cli('R1', 'ip route 10.9.9.0 255.255.255.0 10.12.0.1').trim(), "%Invalid next hop address (it's this router)")
  assert.equal(b.cli('R1', 'ip route 10.9.9.0 255.255.255.0 172.16.0.1').trim(), '') // recursive next hops are legal, like IOS
  assert.deepEqual(b.sb.devices.find((d) => d.name === 'R1')!.routes.length, 1)
})

test('global commands work from a sub-mode and leave it, as on IOS', () => {
  const b = bench([['R1', 'router']], [])
  b.cli('R1', 'conf t', 'int g0/0', 'ip address 10.0.0.1 255.255.255.0', 'router ospf 1')
  assert.match(b.cli('R1', 'network 10.0.0.0 0.0.0.255 area 0', 'do show run'), /network 10\.0\.0\.0 0\.0\.0\.255 area 0/)
  // After a global command the prompt is back in global config, so an interface command is refused.
  assert.match(b.cli('R1', 'int g0/0', 'ip route 0.0.0.0 0.0.0.0 10.0.0.2', 'no shutdown'), /another mode \(you are in R1\(config\)#\)/)
  assert.equal(b.sb.devices[0].routes.length, 1)
  // A half-typed command is still incomplete, and nonsense is still invalid.
  assert.match(b.cli('R1', 'int g0/0', 'ip address 10.0.0.1'), /% Incomplete command/)
  assert.match(b.cli('R1', 'int g0/0', 'flurb'), /% Invalid input detected/)
})
