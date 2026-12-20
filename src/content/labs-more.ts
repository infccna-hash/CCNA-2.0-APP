import type { Lab } from '../game/types'
import { SHUT_LOGS, ipib, pcIp, routes, timeout } from './labs'

// Labs that fill in the rest of the CCNA 200-301 v2.0 blueprint, so every domain has hands-on faults.

const vlanTable = (rows: [string, string, string][]) =>
  [
    'VLAN Name                             Status    Ports',
    '---- -------------------------------- --------- -------------------------------',
    ...rows.map(([id, name, ports]) => `${id.padEnd(5)}${name.padEnd(33)}active    ${ports}`),
  ].join('\n')

const iosPing = (ip: string, ok: boolean) =>
  `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${ip}, timeout is 2 seconds:\n${ok ? '!!!!!\nSuccess rate is 100 percent (5/5), round-trip min/avg/max = 1/1/2 ms' : '.....\nSuccess rate is 0 percent (0/5)'}`

/** Every AD from `from` to 255, for floating-route answers. */
const ads = (from: number) => Array.from({ length: 256 - from }, (_, i) => String(from + i))

export const moreLabs: Lab[] = [
  // ======================= Undercity (domain 1) =======================
  {
    id: 'lab-half-duplex',
    title: 'Half Measures',
    requires: 'u2-cables',
    district: 'undercity',
    briefing: [
      { speaker: 'mara', text: 'The pharmacy terminal is up, but every file copy crawls and pings drop now and then. New patch cable, same problem.' },
      { speaker: 'byte', text: 'Link is up, so it is not dead. It is unhappy. The counters will say why.' },
    ],
    symptom: 'PC1 on SW1 Gi0/1 loses packets and runs slow. The link is up.',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 10, y: 28, ip: '10.0.1.10' },
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 48, y: 28 },
      { id: 'srv', name: 'FILES', kind: 'server', x: 88, y: 28, ip: '10.0.1.200' },
    ],
    links: [
      { a: 'pc1', b: 'sw1', lb: 'g0/1' },
      { a: 'sw1', b: 'srv', la: 'g0/2' },
    ],
    trip: ['pc1', 'sw1', 'srv', 'sw1', 'pc1'],
    breakAt: 1,
    pingCmd: 'C:\\> ping -n 50 10.0.1.200',
    failText: 'Packets: Sent = 50, Received = 41, Lost = 9 (18% loss)',
    consoles: {
      sw1: [
        {
          cmd: 'show interfaces status',
          before:
            'Port      Name   Status       Vlan  Duplex  Speed Type\nGi0/1            connected    1       half    100 10/100/1000BaseTX\nGi0/2            connected    1     a-full a-1000 10/100/1000BaseTX',
          after:
            'Port      Name   Status       Vlan  Duplex  Speed Type\nGi0/1            connected    1     a-full a-1000 10/100/1000BaseTX\nGi0/2            connected    1     a-full a-1000 10/100/1000BaseTX',
        },
        {
          cmd: 'show interfaces gigabitethernet0/1',
          before:
            'GigabitEthernet0/1 is up, line protocol is up (connected)\n  Half-duplex, 100Mb/s, media type is 10/100/1000BaseTX\n  5 minute input rate 812000 bits/sec, 140 packets/sec\n     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored\n     0 output errors, 1873 collisions, 0 interface resets\n     0 babbles, 412 late collision, 0 deferred',
          after:
            'GigabitEthernet0/1 is up, line protocol is up (connected)\n  Full-duplex, 1000Mb/s, media type is 10/100/1000BaseTX\n  5 minute input rate 9120000 bits/sec, 910 packets/sec\n     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored\n     0 output errors, 0 collisions, 1 interface resets\n     0 babbles, 0 late collision, 0 deferred',
        },
        {
          cmd: 'show running-config interface gigabitethernet0/1',
          before: 'interface GigabitEthernet0/1\n speed 100\n duplex half\nend',
          after: 'interface GigabitEthernet0/1\nend',
        },
      ],
      pc1: [{ cmd: 'ipconfig', before: pcIp('10.0.1.10', '255.255.255.0', '10.0.1.1') }],
    },
    fix: {
      device: 'sw1',
      context: ['interface g0/1'],
      steps: [['duplex auto'], ['speed auto']],
      stepLogs: [['(duplex is auto now; speed is still hard-set to 100, so autonegotiation cannot finish)']],
      logs: SHUT_LOGS('GigabitEthernet0/1'),
      traps: [{ match: ['duplex full'], out: '% The PC autonegotiates. Hard-coding one side breaks negotiation and the mismatch stays. Set both duplex and speed back to auto.' }],
    },
    hints: [
      'Up/up but slow and lossy is classic Layer 1 trouble. Look at duplex and the error counters on Gi0/1.',
      'show interfaces g0/1: half duplex, collisions and late collisions. Someone hard-coded speed and duplex.',
      'On SW1: interface g0/1, duplex auto, then speed auto.',
    ],
    debrief: 'Late collisions on the half-duplex side (and CRC/runts on the full side) mean a duplex mismatch. It happens when one end is hard-set and the other autonegotiates. Set both ends to auto, or both to the same fixed values.',
  },
  {
    id: 'lab-no-ra',
    title: 'Silent Router',
    requires: 'u5-ipv6',
    district: 'undercity',
    briefing: [
      { speaker: 'mara', text: 'We lit up IPv6 in the tunnels. The router has its addresses, but the laptops only show fe80 addresses. No 2001 anything.' },
      { speaker: 'byte', text: 'SLAAC hosts wait for a router to advertise the prefix. Is this router acting like a router?' },
    ],
    symptom: 'PC1 gets only a link-local address and cannot ping 2001:db8:2::10.',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 10, y: 28 },
      { id: 'r1', name: 'R1', kind: 'router', x: 50, y: 28 },
      { id: 'srv', name: 'SRV6', kind: 'server', x: 88, y: 28, ip: '2001:db8:2::10' },
    ],
    links: [
      { a: 'pc1', b: 'r1', lb: 'g0/0' },
      { a: 'r1', b: 'srv', la: 'g0/1' },
    ],
    trip: ['pc1', 'r1', 'srv', 'r1', 'pc1'],
    breakAt: 0,
    pingCmd: 'C:\\> ping 2001:db8:2::10',
    failText: 'PING: transmit failed. General failure.',
    consoles: {
      pc1: [
        {
          cmd: 'ipconfig',
          before: 'Ethernet adapter Ethernet:\n\n   Link-local IPv6 Address . . . . . : fe80::250:56ff:fe8a:1a2b%7\n   Default Gateway . . . . . . . . . :',
          after:
            'Ethernet adapter Ethernet:\n\n   IPv6 Address. . . . . . . . . . . : 2001:db8:1::250:56ff:fe8a:1a2b\n   Link-local IPv6 Address . . . . . : fe80::250:56ff:fe8a:1a2b%7\n   Default Gateway . . . . . . . . . : fe80::1%7',
        },
      ],
      r1: [
        {
          cmd: 'show ipv6 interface brief',
          before: 'GigabitEthernet0/0     [up/up]\n    FE80::1\n    2001:DB8:1::1\nGigabitEthernet0/1     [up/up]\n    FE80::1\n    2001:DB8:2::1',
        },
        {
          cmd: 'show running-config | include ipv6',
          before: ' ipv6 address FE80::1 link-local\n ipv6 address 2001:DB8:1::1/64\n ipv6 address FE80::1 link-local\n ipv6 address 2001:DB8:2::1/64',
          after: 'ipv6 unicast-routing\n ipv6 address FE80::1 link-local\n ipv6 address 2001:DB8:1::1/64\n ipv6 address FE80::1 link-local\n ipv6 address 2001:DB8:2::1/64',
        },
        {
          cmd: 'show ipv6 route',
          before: '% IPv6 routing not enabled',
          after:
            'IPv6 Routing Table - default - 5 entries\nC   2001:DB8:1::/64 [0/0]\n     via GigabitEthernet0/0, directly connected\nL   2001:DB8:1::1/128 [0/0]\n     via GigabitEthernet0/0, receive\nC   2001:DB8:2::/64 [0/0]\n     via GigabitEthernet0/1, directly connected\nL   2001:DB8:2::1/128 [0/0]\n     via GigabitEthernet0/1, receive',
        },
      ],
    },
    fix: { device: 'r1', context: [], steps: [['ipv6 unicast-routing']], logs: [] },
    hints: [
      'The PC never learned a prefix or a gateway. Those come from Router Advertisements.',
      'show ipv6 route says IPv6 routing is not enabled. Without it, IOS does not route IPv6 or send RAs.',
      'On R1, in global config: ipv6 unicast-routing.',
    ],
    debrief: 'An interface can have IPv6 addresses while the router still acts like a host. ipv6 unicast-routing makes it forward IPv6 and send Router Advertisements, so SLAAC clients build an address from 2001:db8:1::/64 and use fe80::1 as the gateway.',
  },
  {
    id: 'lab-bad-gateway',
    title: 'Wrong Door',
    requires: 'u6-dhcp',
    district: 'undercity',
    briefing: [
      { speaker: 'mara', text: 'R1 is the DHCP server for the market stalls now. Everyone gets an address. Nobody gets past their own subnet.' },
      { speaker: 'byte', text: 'An address alone is not enough. What else does DHCP hand out?' },
    ],
    symptom: 'PC1 gets 10.1.1.51 from R1, can ping other stalls, but cannot reach 10.0.2.10.',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 10, y: 28 },
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 34, y: 28 },
      { id: 'r1', name: 'R1', kind: 'router', x: 62, y: 28 },
      { id: 'srv', name: 'SRV', kind: 'server', x: 90, y: 28, ip: '10.0.2.10' },
    ],
    links: [
      { a: 'pc1', b: 'sw1' },
      { a: 'sw1', b: 'r1', lb: 'g0/0' },
      { a: 'r1', b: 'srv', la: 'g0/1' },
    ],
    trip: ['pc1', 'sw1', 'r1', 'srv', 'r1', 'sw1', 'pc1'],
    breakAt: 1,
    pingCmd: 'C:\\> ipconfig /renew && ping 10.0.2.10',
    failText: timeout(),
    consoles: {
      pc1: [
        { cmd: 'ipconfig', before: pcIp('10.1.1.51', '255.255.255.0', '10.1.1.254'), after: pcIp('10.1.1.51', '255.255.255.0', '10.1.1.1') },
        { cmd: 'arp -a', before: 'Interface: 10.1.1.51 --- 0x7\n  Internet Address      Physical Address      Type\n  10.1.1.52             00-50-56-8a-11-02     dynamic' },
      ],
      r1: [
        {
          cmd: 'show running-config | section dhcp',
          before: 'ip dhcp excluded-address 10.1.1.1 10.1.1.49\nip dhcp pool STALLS\n network 10.1.1.0 255.255.255.0\n default-router 10.1.1.254\n dns-server 10.0.2.53',
          after: 'ip dhcp excluded-address 10.1.1.1 10.1.1.49\nip dhcp pool STALLS\n network 10.1.1.0 255.255.255.0\n default-router 10.1.1.1\n dns-server 10.0.2.53',
        },
        {
          cmd: 'show ip dhcp binding',
          before: 'Bindings from all pools not associated with VRF:\nIP address      Client-ID/              Lease expiration        Type\n                Hardware address\n10.1.1.51       0100.5056.8a11.01       Dec 21 2089 07:12 AM    Automatic\n10.1.1.52       0100.5056.8a11.02       Dec 21 2089 07:13 AM    Automatic',
        },
        {
          cmd: 'show ip interface brief',
          before: ipib([
            ['GigabitEthernet0/0', '10.1.1.1', 'up', 'up'],
            ['GigabitEthernet0/1', '10.0.2.1', 'up', 'up'],
          ]),
        },
      ],
    },
    fix: { device: 'r1', context: ['ip dhcp pool STALLS'], steps: [['default-router 10.1.1.1']], logs: [] },
    hints: [
      'Local pings work, remote ones do not. That points at the default gateway. Which one did the PC get?',
      'ipconfig shows gateway 10.1.1.254, but R1 is 10.1.1.1. The pool hands out the wrong one.',
      'On R1: ip dhcp pool STALLS, then default-router 10.1.1.1.',
    ],
    debrief: 'A DHCP pool needs network, default-router and usually dns-server. Clients pick up the new gateway when they renew. Also exclude the router and server addresses so the pool never hands them out.',
  },
  {
    id: 'lab-ap-access',
    title: 'Guest Blackout',
    requires: 'u7-wireless',
    district: 'undercity',
    briefing: [
      { speaker: 'mara', text: 'The new FlexConnect AP serves two SSIDs: STAFF on VLAN 10 and GUEST on VLAN 20. Staff connect fine. Guests join and get nothing.' },
      { speaker: 'byte', text: 'One AP, two VLANs. How many VLANs can that switch port carry right now?' },
    ],
    symptom: 'Clients on the GUEST SSID (VLAN 20) get no address. STAFF (VLAN 10) works.',
    devices: [
      { id: 'phone', name: 'GUEST', kind: 'pc', x: 8, y: 40 },
      { id: 'ap', name: 'AP1', kind: 'cloud', x: 30, y: 22 },
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 60, y: 22 },
      { id: 'r1', name: 'R1', kind: 'router', x: 90, y: 22 },
    ],
    links: [
      { a: 'phone', b: 'ap', la: 'wifi' },
      { a: 'ap', b: 'sw1', lb: 'g0/8' },
      { a: 'sw1', b: 'r1', la: 'g0/24' },
    ],
    trip: ['phone', 'ap', 'sw1', 'r1', 'sw1', 'ap', 'phone'],
    breakAt: 2,
    pingCmd: 'GUEST> join SSID GUEST',
    failText: 'No address. (169.254.x.x after timeout)',
    consoles: {
      sw1: [
        {
          cmd: 'show interfaces gigabitethernet0/8 switchport',
          before: 'Name: Gi0/8\nSwitchport: Enabled\nAdministrative Mode: static access\nOperational Mode: static access\nAccess Mode VLAN: 10 (STAFF)\nTrunking Native Mode VLAN: 1 (default)\nTrunking VLANs Enabled: ALL',
          after: 'Name: Gi0/8\nSwitchport: Enabled\nAdministrative Mode: trunk\nOperational Mode: trunk\nAccess Mode VLAN: 10 (STAFF)\nTrunking Native Mode VLAN: 1 (default)\nTrunking VLANs Enabled: ALL',
        },
        { cmd: 'show vlan brief', before: vlanTable([['1', 'default', 'Gi0/1, Gi0/2'], ['10', 'STAFF', 'Gi0/8'], ['20', 'GUEST', '']]) },
        {
          cmd: 'show cdp neighbors',
          before: 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID\nAP1              Gig 0/8           142          T I       C9120AXI  Gig 0\nR1               Gig 0/24          131          R B       ISR4331   Gig 0/0/0',
        },
      ],
    },
    fix: {
      device: 'sw1',
      context: ['interface g0/8'],
      steps: [['switchport mode trunk']],
      logs: ['%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/8, changed state to down', '%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/8, changed state to up'],
    },
    hints: [
      'Each SSID maps to a VLAN. A FlexConnect AP switches both VLANs locally onto the wired port.',
      'show interfaces g0/8 switchport: it is an access port in VLAN 10, so VLAN 20 never leaves the AP.',
      'On SW1: interface g0/8, switchport mode trunk.',
    ],
    debrief: 'Local-mode APs tunnel everything to the WLC, so an access port is enough. FlexConnect and autonomous APs that serve several SSIDs locally need a trunk carrying each SSID\u2019s VLAN. Native VLAN usually = the AP\u2019s management VLAN.',
  },
  // ======================= Market (domain 2) =======================
  {
    id: 'lab-voice',
    title: 'Dead Line',
    requires: 'm3-edge',
    district: 'market',
    briefing: [
      { speaker: 'mara', text: 'New IP phone on desk 5. It powers on, the PC behind it works, but the phone never registers with the call server.' },
      { speaker: 'byte', text: 'Phones like their own VLAN. Did anyone tell the port about it?' },
    ],
    symptom: 'PHONE5 on SW1 Gi0/5 cannot register with the call server 10.150.0.10. The PC behind it works.',
    devices: [
      { id: 'phone', name: 'PHONE5', kind: 'pc', x: 12, y: 28 },
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 50, y: 28 },
      { id: 'cm', name: 'CALLSRV', kind: 'server', x: 88, y: 28, ip: '10.150.0.10' },
    ],
    links: [
      { a: 'phone', b: 'sw1', lb: 'g0/5' },
      { a: 'sw1', b: 'cm', la: 'g0/24' },
    ],
    trip: ['phone', 'sw1', 'cm', 'sw1', 'phone'],
    breakAt: 1,
    pingCmd: 'PHONE5> register 10.150.0.10',
    failText: 'Registering... no voice VLAN from CDP, staying on data VLAN 10. Registration failed.',
    consoles: {
      sw1: [
        {
          cmd: 'show interfaces gigabitethernet0/5 switchport',
          before: 'Name: Gi0/5\nSwitchport: Enabled\nAdministrative Mode: static access\nOperational Mode: static access\nAccess Mode VLAN: 10 (DATA)\nVoice VLAN: none',
          after: 'Name: Gi0/5\nSwitchport: Enabled\nAdministrative Mode: static access\nOperational Mode: static access\nAccess Mode VLAN: 10 (DATA)\nVoice VLAN: 150 (VOICE)',
        },
        {
          cmd: 'show power inline',
          before: 'Interface Admin  Oper       Power   Device              Class Max\n                           (Watts)\n--------- ------ ---------- ------- ------------------- ----- ----\nGi0/5     auto   on         6.3     IP Phone 8845       2     30.0',
        },
        { cmd: 'show vlan brief', before: vlanTable([['1', 'default', 'Gi0/1, Gi0/2'], ['10', 'DATA', 'Gi0/5'], ['150', 'VOICE', '']]), after: vlanTable([['1', 'default', 'Gi0/1, Gi0/2'], ['10', 'DATA', 'Gi0/5'], ['150', 'VOICE', 'Gi0/5']]) },
      ],
    },
    fix: { device: 'sw1', context: ['interface g0/5'], steps: [['switchport voice vlan 150']], logs: [] },
    hints: [
      'PoE is fine (show power inline). The phone is on the data VLAN. It should be on VOICE.',
      'show interfaces g0/5 switchport: Voice VLAN: none.',
      'On SW1: interface g0/5, switchport voice vlan 150.',
    ],
    debrief: 'An access port can carry one data VLAN (untagged, for the PC) and one voice VLAN (tagged, for the phone). The switch tells the phone its voice VLAN with CDP or LLDP-MED.',
  },
  {
    id: 'lab-native',
    title: 'Native Tongue',
    requires: 'm2-trunks',
    district: 'market',
    briefing: [
      { speaker: 'mara', text: 'Management VLAN 99 is the native VLAN on our trunks. I cannot reach SW2\u2019s management IP from SW1, and the logs are shouting.' },
      { speaker: 'byte', text: 'Untagged frames land in whatever native VLAN the far side thinks it has.' },
    ],
    symptom: 'SW1 (10.99.0.1) cannot ping SW2\u2019s management address 10.99.0.2 over the trunk.',
    devices: [
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 25, y: 28, ip: '10.99.0.1' },
      { id: 'sw2', name: 'SW2', kind: 'switch', x: 75, y: 28, ip: '10.99.0.2' },
    ],
    links: [{ a: 'sw1', b: 'sw2', la: 'g0/24', lb: 'g0/24' }],
    trip: ['sw1', 'sw2', 'sw1'],
    breakAt: 0,
    pingCmd: 'SW1# ping 10.99.0.2',
    failText: '.....\nSuccess rate is 0 percent (0/5)',
    consoles: {
      sw1: [
        {
          cmd: 'show interfaces trunk',
          before: 'Port        Mode             Encapsulation  Status        Native vlan\nGi0/24      on               802.1q         trunking      99\n\nPort        Vlans allowed on trunk\nGi0/24      1-4094',
        },
        {
          cmd: 'show logging',
          before: '%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on GigabitEthernet0/24 (99), with SW2 GigabitEthernet0/24 (1).\n%SPANTREE-2-RECV_PVID_ERR: Received BPDU with inconsistent peer vlan id 1 on GigabitEthernet0/24 VLAN99.',
          after: '%SPANTREE-2-UNBLOCK_CONSIST_PORT: Unblocking GigabitEthernet0/24 on VLAN0099. Port consistency restored.',
        },
      ],
      sw2: [
        {
          cmd: 'show interfaces trunk',
          before: 'Port        Mode             Encapsulation  Status        Native vlan\nGi0/24      on               802.1q         trunking      1\n\nPort        Vlans allowed on trunk\nGi0/24      1-4094',
          after: 'Port        Mode             Encapsulation  Status        Native vlan\nGi0/24      on               802.1q         trunking      99\n\nPort        Vlans allowed on trunk\nGi0/24      1-4094',
        },
        { cmd: 'show running-config interface gigabitethernet0/24', before: 'interface GigabitEthernet0/24\n switchport mode trunk\nend', after: 'interface GigabitEthernet0/24\n switchport trunk native vlan 99\n switchport mode trunk\nend' },
      ],
    },
    fix: { device: 'sw2', context: ['interface g0/24'], steps: [['switchport trunk native vlan 99']], logs: [] },
    hints: [
      'The logs on SW1 name the problem outright. Read them.',
      'SW1 uses native VLAN 99, SW2 still uses the default, VLAN 1. Both ends must match.',
      'On SW2: interface g0/24, switchport trunk native vlan 99.',
    ],
    debrief: 'Native VLAN frames cross the trunk untagged, so a mismatch silently joins two different VLANs. CDP warns about it and PVST+ blocks the VLAN. Best practice: an unused native VLAN, the same on both ends.',
  },
  {
    id: 'lab-roas',
    title: 'Crossed Wires',
    requires: 'm4-intervlan',
    district: 'market',
    briefing: [
      { speaker: 'mara', text: 'Router on a stick for the two market VLANs. Vendors in VLAN 10 work. The arcade in VLAN 20 cannot even ping its gateway.' },
      { speaker: 'byte', text: 'Each subinterface listens for one VLAN tag. Which tag is .20 listening for?' },
    ],
    symptom: 'PC20 in VLAN 20 (10.20.0.20) cannot ping its gateway 10.20.0.1 on R1 g0/0.20.',
    devices: [
      { id: 'pc20', name: 'PC20', kind: 'pc', x: 10, y: 28, ip: '10.20.0.20' },
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 45, y: 28 },
      { id: 'r1', name: 'R1', kind: 'router', x: 85, y: 28 },
    ],
    links: [
      { a: 'pc20', b: 'sw1', lb: 'g0/2' },
      { a: 'sw1', b: 'r1', la: 'g0/24 trunk', lb: 'g0/0' },
    ],
    trip: ['pc20', 'sw1', 'r1', 'sw1', 'pc20'],
    breakAt: 2,
    pingCmd: 'C:\\> ping 10.20.0.1',
    failText: timeout(),
    consoles: {
      r1: [
        {
          cmd: 'show running-config | section interface',
          before: 'interface GigabitEthernet0/0\n no ip address\ninterface GigabitEthernet0/0.10\n encapsulation dot1Q 10\n ip address 10.10.0.1 255.255.255.0\ninterface GigabitEthernet0/0.20\n encapsulation dot1Q 30\n ip address 10.20.0.1 255.255.255.0',
          after: 'interface GigabitEthernet0/0\n no ip address\ninterface GigabitEthernet0/0.10\n encapsulation dot1Q 10\n ip address 10.10.0.1 255.255.255.0\ninterface GigabitEthernet0/0.20\n encapsulation dot1Q 20\n ip address 10.20.0.1 255.255.255.0',
        },
        {
          cmd: 'show vlans',
          before: 'Virtual LAN ID:  10 (IEEE 802.1Q Encapsulation)\n   vLAN Trunk Interface:   GigabitEthernet0/0.10\n\nVirtual LAN ID:  30 (IEEE 802.1Q Encapsulation)\n   vLAN Trunk Interface:   GigabitEthernet0/0.20',
          after: 'Virtual LAN ID:  10 (IEEE 802.1Q Encapsulation)\n   vLAN Trunk Interface:   GigabitEthernet0/0.10\n\nVirtual LAN ID:  20 (IEEE 802.1Q Encapsulation)\n   vLAN Trunk Interface:   GigabitEthernet0/0.20',
        },
        { cmd: 'show ip interface brief', before: ipib([['GigabitEthernet0/0', 'unassigned', 'up', 'up'], ['GigabitEthernet0/0.10', '10.10.0.1', 'up', 'up'], ['GigabitEthernet0/0.20', '10.20.0.1', 'up', 'up']]) },
      ],
      sw1: [{ cmd: 'show interfaces trunk', before: 'Port        Mode             Encapsulation  Status        Native vlan\nGi0/24      on               802.1q         trunking      1\n\nPort        Vlans allowed and active in management domain\nGi0/24      1,10,20' }],
    },
    fix: { device: 'r1', context: ['interface g0/0.20'], steps: [['encapsulation dot1q 20']], logs: [] },
    hints: [
      'The trunk carries VLAN 20. So does R1 accept VLAN 20 tags?',
      'show vlans on R1: subinterface g0/0.20 is set for VLAN 30. The subinterface number is just a name; the encapsulation line decides.',
      'On R1: interface g0/0.20, encapsulation dot1q 20.',
    ],
    debrief: 'Router on a stick: one subinterface per VLAN, each with encapsulation dot1q <vlan> and that VLAN\u2019s gateway IP. Numbering subinterfaces after the VLAN is a convention, not a rule; the encapsulation must match the tag.',
  },
  {
    id: 'lab-l3-switch',
    title: 'Dead Junction',
    requires: 'm4-intervlan',
    district: 'market',
    briefing: [
      { speaker: 'mara', text: 'We replaced the old router with a Layer 3 switch. Both SVIs are up. Every host pings its gateway. Nobody crosses between VLANs.' },
      { speaker: 'byte', text: 'Having IPs on VLAN interfaces does not make a switch a router. One word does.' },
    ],
    symptom: 'PC10 (VLAN 10) can ping 10.10.0.1 but not PC20 (VLAN 20, 10.20.0.20).',
    devices: [
      { id: 'pc10', name: 'PC10', kind: 'pc', x: 12, y: 40, ip: '10.10.0.10' },
      { id: 'msw', name: 'CORE', kind: 'switch', x: 50, y: 18 },
      { id: 'pc20', name: 'PC20', kind: 'pc', x: 88, y: 40, ip: '10.20.0.20' },
    ],
    links: [
      { a: 'pc10', b: 'msw', lb: 'g1/0/1' },
      { a: 'msw', b: 'pc20', la: 'g1/0/2' },
    ],
    trip: ['pc10', 'msw', 'pc20', 'msw', 'pc10'],
    breakAt: 1,
    pingCmd: 'C:\\> ping 10.20.0.20',
    failText: timeout(),
    consoles: {
      msw: [
        { cmd: 'show ip interface brief', before: ipib([['Vlan10', '10.10.0.1', 'up', 'up'], ['Vlan20', '10.20.0.1', 'up', 'up']]) },
        {
          cmd: 'show ip route',
          before: 'Default gateway is not set\n\nHost               Gateway           Last Use    Total Uses  Interface\nICMP redirect cache is empty',
          after: routes(['      10.0.0.0/8 is variably subnetted, 4 subnets, 2 masks', 'C        10.10.0.0/24 is directly connected, Vlan10', 'L        10.10.0.1/32 is directly connected, Vlan10', 'C        10.20.0.0/24 is directly connected, Vlan20', 'L        10.20.0.1/32 is directly connected, Vlan20']),
        },
      ],
      pc10: [{ cmd: 'ipconfig', before: pcIp('10.10.0.10', '255.255.255.0', '10.10.0.1') }],
    },
    fix: { device: 'msw', context: [], steps: [['ip routing']], logs: [] },
    hints: [
      'Each host reaches its own SVI. The switch is not passing packets between SVIs.',
      'show ip route prints "Default gateway is not set": the switch is acting like a host, not a router.',
      'On CORE, in global config: ip routing.',
    ],
    debrief: 'A Layer 3 switch routes between SVIs only after ip routing. Then it has a real routing table with connected routes for each SVI. An SVI is up/up only if its VLAN exists and has an active port.',
  },
  {
    id: 'lab-channel',
    title: 'Two Shy Switches',
    requires: 'm5-etherchannel',
    district: 'market',
    briefing: [
      { speaker: 'mara', text: 'Two uplinks between SW1 and SW2, configured as an LACP bundle on both ends. The port-channel never comes up and one link is blocked by STP.' },
      { speaker: 'byte', text: 'LACP has a talker and a listener. What if both just listen?' },
    ],
    symptom: 'Port-channel 1 between SW1 and SW2 stays down. Gi0/1 and Gi0/2 show as stand-alone ports.',
    devices: [
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 25, y: 28 },
      { id: 'sw2', name: 'SW2', kind: 'switch', x: 75, y: 28 },
    ],
    links: [{ a: 'sw1', b: 'sw2', la: 'g0/1-2', lb: 'g0/1-2' }],
    trip: ['sw1', 'sw2', 'sw1'],
    breakAt: 0,
    pingCmd: 'SW1# show etherchannel summary',
    failText: 'Po1(SD)  LACP  Gi0/1(I) Gi0/2(I)   <- down, stand-alone',
    consoles: {
      sw1: [
        {
          cmd: 'show etherchannel summary',
          before: 'Flags:  D - down        P - bundled in port-channel\n        I - stand-alone s - suspended\n        S - Layer2      U - in use\n\nGroup  Port-channel  Protocol    Ports\n------+-------------+-----------+------------------\n1      Po1(SD)         LACP      Gi0/1(I)    Gi0/2(I)',
          after: 'Flags:  D - down        P - bundled in port-channel\n        I - stand-alone s - suspended\n        S - Layer2      U - in use\n\nGroup  Port-channel  Protocol    Ports\n------+-------------+-----------+------------------\n1      Po1(SU)         LACP      Gi0/1(P)    Gi0/2(P)',
        },
        { cmd: 'show running-config interface gigabitethernet0/1', before: 'interface GigabitEthernet0/1\n switchport mode trunk\n channel-group 1 mode passive\nend', after: 'interface GigabitEthernet0/1\n switchport mode trunk\n channel-group 1 mode active\nend' },
      ],
      sw2: [
        { cmd: 'show running-config interface gigabitethernet0/1', before: 'interface GigabitEthernet0/1\n switchport mode trunk\n channel-group 1 mode passive\nend' },
        { cmd: 'show etherchannel summary', before: 'Group  Port-channel  Protocol    Ports\n------+-------------+-----------+------------------\n1      Po1(SD)         LACP      Gi0/1(I)    Gi0/2(I)', after: 'Group  Port-channel  Protocol    Ports\n------+-------------+-----------+------------------\n1      Po1(SU)         LACP      Gi0/1(P)    Gi0/2(P)' },
      ],
    },
    fix: {
      device: 'sw1',
      context: ['interface range g0/1 - 2'],
      steps: [['channel-group 1 mode active']],
      logs: ['%EC-5-BUNDLE: Interface Gi0/1 joined port-channel Po1', '%EC-5-BUNDLE: Interface Gi0/2 joined port-channel Po1', '%LINK-3-UPDOWN: Interface Port-channel1, changed state to up', '%LINEPROTO-5-UPDOWN: Line protocol on Interface Port-channel1, changed state to up'],
      traps: [{ match: ['channel-group 1 mode on'], out: '% "on" does not negotiate. The other side runs LACP, so the bundle would still not form (and could loop). Use LACP active.' }],
    },
    hints: [
      'Compare the channel-group mode on both switches.',
      'Both ends are passive. Passive only answers LACP; nobody starts the conversation.',
      'On SW1: interface range g0/1 - 2, channel-group 1 mode active.',
    ],
    debrief: 'LACP: active + active or active + passive bundles; passive + passive never does. PAgP: desirable + desirable or desirable + auto. Change members together with interface range, so their settings stay identical.',
  },
  {
    id: 'lab-wrong-root',
    title: 'Old King',
    requires: 'm8-stp',
    district: 'market',
    briefing: [
      { speaker: 'mara', text: 'Traffic between the two distribution switches takes the long way through an ancient access switch in a cupboard. Its uplinks are 100 Mb.' },
      { speaker: 'byte', text: 'Spanning tree builds the tree around the root. Who got crowned?' },
    ],
    symptom: 'Traffic in VLAN 10 from DIST1 to DIST2 is forced through OLDSW, the slowest switch. The direct link is blocking.',
    devices: [
      { id: 'd1', name: 'DIST1', kind: 'switch', x: 18, y: 20 },
      { id: 'd2', name: 'DIST2', kind: 'switch', x: 82, y: 20 },
      { id: 'old', name: 'OLDSW', kind: 'switch', x: 50, y: 44 },
    ],
    links: [
      { a: 'd1', b: 'd2', la: 'g0/1', lb: 'g0/1' },
      { a: 'd1', b: 'old', la: 'g0/2', lb: 'f0/1' },
      { a: 'd2', b: 'old', la: 'g0/2', lb: 'f0/2' },
    ],
    trip: ['d1', 'd2', 'd1'],
    breakAt: 0,
    pingCmd: 'DIST1# trace path to DIST2',
    failText: 'Path: DIST1 -> OLDSW (100 Mb) -> DIST2. Direct Gi0/1 link is blocking.',
    consoles: {
      d1: [
        {
          cmd: 'show spanning-tree vlan 10',
          before: 'VLAN0010\n  Spanning tree enabled protocol rstp\n  Root ID    Priority    4106\n             Address     0019.e8aa.0001\n             Cost        19\n             Port        2 (GigabitEthernet0/2)\n  Bridge ID  Priority    32778  (priority 32768 sys-id-ext 10)\n\nInterface           Role Sts Cost      Prio.Nbr Type\n------------------- ---- --- --------- -------- -----\nGi0/1               Altn BLK 4         128.1    P2p\nGi0/2               Root FWD 19        128.2    P2p',
          after: 'VLAN0010\n  Spanning tree enabled protocol rstp\n  Root ID    Priority    10\n             Address     5c5a.c7d1.0001\n             This bridge is the root\n  Bridge ID  Priority    10     (priority 0 sys-id-ext 10)\n\nInterface           Role Sts Cost      Prio.Nbr Type\n------------------- ---- --- --------- -------- -----\nGi0/1               Desg FWD 4         128.1    P2p\nGi0/2               Desg FWD 4         128.2    P2p',
        },
      ],
      old: [
        { cmd: 'show spanning-tree vlan 10', before: 'VLAN0010\n  Root ID    Priority    4106\n             Address     0019.e8aa.0001\n             This bridge is the root\n  Bridge ID  Priority    4106  (priority 4096 sys-id-ext 10)', after: 'VLAN0010\n  Root ID    Priority    10\n             Address     5c5a.c7d1.0001\n  Bridge ID  Priority    4106  (priority 4096 sys-id-ext 10)\n\nFa0/2               Altn BLK 19' },
        { cmd: 'show running-config | include spanning', before: 'spanning-tree mode rapid-pvst\nspanning-tree vlan 1-4094 priority 4096' },
      ],
      d2: [{ cmd: 'show spanning-tree root', before: 'Vlan             Root ID              Cost  Time Age Dly  Root Port\n---------------- -------------------- ----- ---- --- ---  ---------\nVLAN0010          4106 0019.e8aa.0001  19    2   20  15  Gi0/2' }],
    },
    fix: {
      device: 'd1',
      context: [],
      steps: [['spanning-tree vlan 10 root primary', 'spanning-tree vlan 10 priority 0']],
      logs: ['(root primary saw a root at 4096, so it set DIST1 to 4096 less: priority 0)', '%SPANTREE-6-ROOTCHANGE: Root Changed for vlan 10: New Root Port is none. New Root Mac Address is 5c5a.c7d1.0001'],
      traps: [{ match: ['spanning-tree vlan 10 priority 4096', 'spanning-tree vlan 10 priority 8192', 'spanning-tree vlan 10 priority 24576', 'spanning-tree vlan 10 root secondary'], out: '% Not low enough: OLDSW has 4096 and a lower MAC, so it stays root. Use root primary or priority 0.' }],
    },
    hints: [
      'Find the root bridge for VLAN 10 and compare priorities.',
      'OLDSW has priority 4096, so it wins. DIST1 should be the root.',
      'On DIST1: spanning-tree vlan 10 root primary.',
    ],
    debrief: 'Lowest bridge ID wins the root election. Pick the root on purpose: root primary (or a low priority, steps of 4096) on the core/distribution switch, root secondary on its partner. Root Guard on downlinks stops a stray switch from taking over.',
  },
  // ======================= Highway (domain 3) =======================
  {
    id: 'lab-no-default',
    title: 'Road to Nowhere',
    requires: 'h3-static',
    district: 'highway',
    briefing: [
      { speaker: 'mara', text: 'The branch reaches HQ fine, but nothing on the Internet. The ISP swears their side is up.' },
      { speaker: 'byte', text: 'A small branch does not need every route on Earth. It needs one route for everything else.' },
    ],
    symptom: 'PC1 at the branch cannot reach 8.8.8.8. Internal networks work.',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 8, y: 28, ip: '10.7.1.10' },
      { id: 'r1', name: 'BR1', kind: 'router', x: 40, y: 28 },
      { id: 'isp', name: 'ISP', kind: 'cloud', x: 70, y: 28 },
      { id: 'web', name: '8.8.8.8', kind: 'server', x: 93, y: 28 },
    ],
    links: [
      { a: 'pc1', b: 'r1', lb: 'g0/0' },
      { a: 'r1', b: 'isp', la: 'g0/1 .2', lb: '.1' },
      { a: 'isp', b: 'web' },
    ],
    trip: ['pc1', 'r1', 'isp', 'web', 'isp', 'r1', 'pc1'],
    breakAt: 1,
    pingCmd: 'C:\\> ping 8.8.8.8',
    failText: 'Reply from 10.7.1.1: Destination host unreachable.',
    consoles: {
      r1: [
        {
          cmd: 'show ip route',
          before: routes(['      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks', 'C        10.7.1.0/24 is directly connected, GigabitEthernet0/0', 'L        10.7.1.1/32 is directly connected, GigabitEthernet0/0', '      203.0.113.0/24 is variably subnetted, 2 subnets, 2 masks', 'C        203.0.113.0/30 is directly connected, GigabitEthernet0/1', 'L        203.0.113.2/32 is directly connected, GigabitEthernet0/1']),
          after: routes(['S*    0.0.0.0/0 [1/0] via 203.0.113.1', '      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks', 'C        10.7.1.0/24 is directly connected, GigabitEthernet0/0', 'L        10.7.1.1/32 is directly connected, GigabitEthernet0/0', '      203.0.113.0/24 is variably subnetted, 2 subnets, 2 masks', 'C        203.0.113.0/30 is directly connected, GigabitEthernet0/1', 'L        203.0.113.2/32 is directly connected, GigabitEthernet0/1'], 'Gateway of last resort is 203.0.113.1 to network 0.0.0.0'),
        },
        { cmd: 'ping 203.0.113.1', before: iosPing('203.0.113.1', true) },
      ],
    },
    fix: {
      device: 'r1',
      context: [],
      steps: [['ip route 0.0.0.0 0.0.0.0 203.0.113.1', 'ip route 0.0.0.0 0.0.0.0 g0/1 203.0.113.1']],
      logs: [],
      traps: [{ match: ['ip route 0.0.0.0 255.255.255.255 203.0.113.1'], out: '% A default route has mask 0.0.0.0 (match everything). 255.255.255.255 would be a host route.' }],
    },
    hints: [
      'BR1 answers "unreachable", so it has no route for 8.8.8.8. What about a catch-all route?',
      'show ip route: "Gateway of last resort is not set".',
      'On BR1: ip route 0.0.0.0 0.0.0.0 203.0.113.1.',
    ],
    debrief: 'A default route (0.0.0.0/0) matches every destination, but it is the shortest possible prefix, so any more specific route still wins. It shows up as S* and becomes the gateway of last resort. NAT would also be needed for private hosts in real life.',
  },
  {
    id: 'lab-floating',
    title: 'The Sinking Float',
    requires: 'h4-floating',
    district: 'highway',
    briefing: [
      { speaker: 'mara', text: 'The fiber to HQ is up and OSPF is learning the default route over it. Still, all traffic crawls over the LTE backup. The LTE bill is on fire.' },
      { speaker: 'byte', text: 'A backup route should float under the water until it is needed. This one is sitting on top.' },
    ],
    symptom: 'BR2 sends Internet traffic over the LTE backup (198.51.100.1) even though the fiber and OSPF are up.',
    devices: [
      { id: 'br', name: 'BR2', kind: 'router', x: 16, y: 28 },
      { id: 'hq', name: 'HQ', kind: 'router', x: 58, y: 14 },
      { id: 'lte', name: 'LTE', kind: 'cloud', x: 58, y: 44 },
      { id: 'net', name: 'NET', kind: 'cloud', x: 90, y: 28 },
    ],
    links: [
      { a: 'br', b: 'hq', la: 'g0/1 fiber' },
      { a: 'br', b: 'lte', la: 'g0/2' },
      { a: 'hq', b: 'net' },
      { a: 'lte', b: 'net' },
    ],
    trip: ['br', 'hq', 'net', 'hq', 'br'],
    breakAt: 0,
    pingCmd: 'BR2# traceroute 8.8.8.8',
    failText: '  1 198.51.100.1 48 msec  <- via LTE backup, not the fiber',
    consoles: {
      br: [
        { cmd: 'show ip route 0.0.0.0', before: 'Routing entry for 0.0.0.0 0.0.0.0, supernet\n  Known via "static", distance 5, metric 0, candidate default path\n  Routing Descriptor Blocks:\n  * 198.51.100.1\n      Route metric is 0, traffic share count is 1', after: 'Routing entry for 0.0.0.0 0.0.0.0, supernet\n  Known via "ospf 1", distance 110, metric 1, candidate default path\n  Routing Descriptor Blocks:\n  * 10.0.99.1, from 1.1.1.1, via GigabitEthernet0/1\n      Route metric is 1, traffic share count is 1' },
        { cmd: 'show running-config | include ip route', before: 'ip route 0.0.0.0 0.0.0.0 198.51.100.1 5', after: 'ip route 0.0.0.0 0.0.0.0 198.51.100.1 200' },
        { cmd: 'show ip ospf neighbor', before: 'Neighbor ID     Pri   State           Dead Time   Address         Interface\n1.1.1.1           0   FULL/  -        00:00:35    10.0.99.1       GigabitEthernet0/1' },
      ],
    },
    fix: {
      device: 'br',
      context: [],
      steps: [ads(111).map((d) => `ip route 0.0.0.0 0.0.0.0 198.51.100.1 ${d}`)],
      logs: ['(the OSPF default, AD 110, is installed; the static now floats behind it)'],
      traps: [
        { match: ads(1).slice(0, 110).map((d) => `ip route 0.0.0.0 0.0.0.0 198.51.100.1 ${d}`), out: '% An AD of 110 or less still ties or beats OSPF (110). The backup must have a HIGHER AD, like 200.' },
        { match: ['ip route 0.0.0.0 0.0.0.0 198.51.100.1'], out: '% No AD means AD 1: the backup would beat OSPF even harder. Add a distance above 110, like 200.' },
      ],
    },
    hints: [
      'Two routes to 0.0.0.0/0: OSPF (AD 110) over the fiber and a static over LTE. Lower AD wins.',
      'The static route has AD 5. It beats OSPF\u2019s 110 every time.',
      'On BR2: ip route 0.0.0.0 0.0.0.0 198.51.100.1 200 (re-entering the route with a new distance replaces it).',
    ],
    debrief: 'Same prefix, different sources: the lowest administrative distance goes into the table. A floating static route needs an AD higher than the main route (OSPF 110, EIGRP 90), so it only appears when the main route is gone.',
  },
  {
    id: 'lab-passive',
    title: 'Too Quiet',
    requires: 'h6-ospf-config',
    district: 'highway',
    briefing: [
      { speaker: 'mara', text: 'Someone "hardened" OSPF on R1 last night. Today R1 and R2 have no adjacency.' },
      { speaker: 'byte', text: 'Hardening OSPF usually means silencing it toward users. Maybe someone silenced too much.' },
    ],
    symptom: 'No OSPF neighbors between R1 and R2. PC1 cannot reach SRV (10.2.2.10).',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 8, y: 28, ip: '10.1.1.10' },
      { id: 'r1', name: 'R1', kind: 'router', x: 34, y: 28 },
      { id: 'r2', name: 'R2', kind: 'router', x: 64, y: 28 },
      { id: 'srv', name: 'SRV', kind: 'server', x: 92, y: 28, ip: '10.2.2.10' },
    ],
    links: [
      { a: 'pc1', b: 'r1', lb: 'g0/1' },
      { a: 'r1', b: 'r2', la: 'g0/0', lb: 'g0/0' },
      { a: 'r2', b: 'srv', la: 'g0/1' },
    ],
    trip: ['pc1', 'r1', 'r2', 'srv', 'r2', 'r1', 'pc1'],
    breakAt: 1,
    pingCmd: 'C:\\> ping 10.2.2.10',
    failText: 'Reply from 10.1.1.1: Destination host unreachable.',
    consoles: {
      r1: [
        {
          cmd: 'show ip protocols',
          before: 'Routing Protocol is "ospf 1"\n  Router ID 1.1.1.1\n  Routing for Networks:\n    10.0.12.0 0.0.0.3 area 0\n    10.1.1.0 0.0.0.255 area 0\n  Passive Interface(s):\n    GigabitEthernet0/0\n    GigabitEthernet0/1',
          after: 'Routing Protocol is "ospf 1"\n  Router ID 1.1.1.1\n  Routing for Networks:\n    10.0.12.0 0.0.0.3 area 0\n    10.1.1.0 0.0.0.255 area 0\n  Passive Interface(s):\n    GigabitEthernet0/1',
        },
        { cmd: 'show ip ospf neighbor', before: '', after: 'Neighbor ID     Pri   State           Dead Time   Address         Interface\n2.2.2.2           1   FULL/DR         00:00:37    10.0.12.2       GigabitEthernet0/0' },
        { cmd: 'show running-config | section ospf', before: 'router ospf 1\n router-id 1.1.1.1\n passive-interface default\n network 10.0.12.0 0.0.0.3 area 0\n network 10.1.1.0 0.0.0.255 area 0', after: 'router ospf 1\n router-id 1.1.1.1\n passive-interface default\n no passive-interface GigabitEthernet0/0\n network 10.0.12.0 0.0.0.3 area 0\n network 10.1.1.0 0.0.0.255 area 0' },
      ],
      r2: [{ cmd: 'show ip ospf neighbor', before: '', after: 'Neighbor ID     Pri   State           Dead Time   Address         Interface\n1.1.1.1           1   FULL/BDR        00:00:31    10.0.12.1       GigabitEthernet0/0' }],
    },
    fix: {
      device: 'r1',
      context: ['router ospf 1'],
      steps: [['no passive-interface g0/0']],
      logs: ['%OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on GigabitEthernet0/0 from LOADING to FULL, Loading Done'],
      traps: [{ match: ['no passive-interface default'], out: '% That would make every interface active, including Gi0/1 toward users. Open only the transit link: no passive-interface g0/0.' }],
    },
    hints: [
      'A passive interface still advertises its network but sends no hellos. No hellos, no neighbor.',
      'show ip protocols on R1: passive-interface default made Gi0/0, the link to R2, passive too.',
      'On R1: router ospf 1, no passive-interface g0/0.',
    ],
    debrief: 'passive-interface default + no passive-interface on transit links is good practice: no hellos leak toward users, but neighbors still form where they should. The LAN subnet is still advertised.',
  },
  {
    id: 'lab-preempt',
    title: 'The Lazy Twin',
    requires: 'h8-fhrp',
    district: 'highway',
    briefing: [
      { speaker: 'mara', text: 'R1 came back from maintenance with priority 110, but R2 is still the active gateway. R2\u2019s uplink is flaky and users suffer.' },
      { speaker: 'byte', text: 'A higher priority is not enough. HSRP will not take the job back unless it is allowed to.' },
    ],
    symptom: 'HSRP group 1: R2 (priority 100) stays active even though R1 (priority 110) is back.',
    devices: [
      { id: 'pc', name: 'PC1', kind: 'pc', x: 10, y: 28, ip: 'gw 10.0.0.1' },
      { id: 'sw', name: 'SW1', kind: 'switch', x: 38, y: 28 },
      { id: 'r1', name: 'R1', kind: 'router', x: 74, y: 12 },
      { id: 'r2', name: 'R2', kind: 'router', x: 74, y: 44 },
    ],
    links: [
      { a: 'pc', b: 'sw' },
      { a: 'sw', b: 'r1', lb: 'g0/0 .2' },
      { a: 'sw', b: 'r2', lb: 'g0/0 .3' },
    ],
    trip: ['pc', 'sw', 'r1', 'sw', 'pc'],
    breakAt: 1,
    pingCmd: 'R1# show standby brief',
    failText: 'Gi0/0  1  110  Standby  10.0.0.3  local  10.0.0.1   <- R2 still active',
    consoles: {
      r1: [
        {
          cmd: 'show standby brief',
          before: '                     P indicates configured to preempt.\n                     |\nInterface   Grp  Pri P State   Active          Standby         Virtual IP\nGi0/0       1    110   Standby 10.0.0.3        local           10.0.0.1',
          after: '                     P indicates configured to preempt.\n                     |\nInterface   Grp  Pri P State   Active          Standby         Virtual IP\nGi0/0       1    110 P Active  local           10.0.0.3        10.0.0.1',
        },
        { cmd: 'show running-config interface gigabitethernet0/0', before: 'interface GigabitEthernet0/0\n ip address 10.0.0.2 255.255.255.0\n standby 1 ip 10.0.0.1\n standby 1 priority 110\nend', after: 'interface GigabitEthernet0/0\n ip address 10.0.0.2 255.255.255.0\n standby 1 ip 10.0.0.1\n standby 1 priority 110\n standby 1 preempt\nend' },
      ],
      r2: [{ cmd: 'show standby brief', before: 'Interface   Grp  Pri P State   Active          Standby         Virtual IP\nGi0/0       1    100   Active  local           10.0.0.2        10.0.0.1', after: 'Interface   Grp  Pri P State   Active          Standby         Virtual IP\nGi0/0       1    100   Standby 10.0.0.2        local           10.0.0.1' }],
    },
    fix: { device: 'r1', context: ['interface g0/0'], steps: [['standby 1 preempt']], logs: ['%HSRP-5-STATECHANGE: GigabitEthernet0/0 Grp 1 state Standby -> Active'] },
    hints: [
      'Who is active, and is the higher-priority router allowed to take over?',
      'show standby brief on R1: no P in the preempt column.',
      'On R1: interface g0/0, standby 1 preempt.',
    ],
    debrief: 'HSRP preemption is off by default, so a recovered router with a higher priority waits as standby. VRRP preempts by default. Read show standby brief: Pri, P (preempt), State, Active and Virtual IP.',
  },
  // ======================= Citadel (domain 4) =======================
  {
    id: 'lab-telnet-only',
    title: 'Open Window',
    requires: 'c1-access',
    district: 'citadel',
    briefing: [
      { speaker: 'mara', text: 'Audit failed: the Citadel core still takes Telnet, and SSH sessions are refused. Keys and users are already set up.' },
      { speaker: 'byte', text: 'The vty lines decide which doors are open.' },
    ],
    symptom: 'ssh admin@10.0.0.1 is refused. Telnet to the same router works.',
    devices: [
      { id: 'adm', name: 'ADMIN', kind: 'pc', x: 15, y: 28, ip: '10.0.0.50' },
      { id: 'r1', name: 'CORE1', kind: 'router', x: 75, y: 28, ip: '10.0.0.1' },
    ],
    links: [{ a: 'adm', b: 'r1', lb: 'g0/0' }],
    trip: ['adm', 'r1', 'adm'],
    breakAt: 1,
    pingCmd: '$ ssh admin@10.0.0.1',
    failText: 'ssh: connect to host 10.0.0.1 port 22: Connection refused',
    consoles: {
      r1: [
        { cmd: 'show running-config | section line vty', before: 'line vty 0 4\n login local\n transport input telnet', after: 'line vty 0 4\n login local\n transport input ssh' },
        { cmd: 'show ip ssh', before: 'SSH Enabled - version 2.0\nAuthentication methods:publickey,keyboard-interactive,password\nAuthentication timeout: 120 secs; Authentication retries: 3' },
        { cmd: 'show crypto key mypubkey rsa', before: '% Key pair was generated at: 09:14:02 UTC Dec 19 2089\nKey name: CORE1.grid.neon\nKey type: RSA KEYS\n Storage Device: private-config\n Usage: General Purpose Key\n Key is not exportable. Redundancy enabled.' },
      ],
    },
    fix: {
      device: 'r1',
      context: ['line vty 0 4'],
      steps: [['transport input ssh']],
      logs: [],
      traps: [{ match: ['transport input all', 'transport input telnet ssh', 'transport input ssh telnet'], out: '% That opens SSH but keeps Telnet too, and the audit wants Telnet gone. Allow only SSH.' }],
    },
    hints: [
      'SSH itself is enabled (show ip ssh). So what is refusing port 22?',
      'The vty lines only accept Telnet: transport input telnet.',
      'On CORE1: line vty 0 4, transport input ssh.',
    ],
    debrief: 'SSH needs a hostname, a domain name, an RSA key, a local user (or AAA) and vty lines with login local and transport input ssh. Telnet sends everything, passwords included, in clear text.',
  },
  {
    id: 'lab-dns',
    title: 'Nameless',
    requires: 'c5-dns',
    district: 'citadel',
    briefing: [
      { speaker: 'mara', text: 'Our router scripts use names like backup.grid.neon. Since the move, the router cannot resolve anything, but pinging the IPs works.' },
      { speaker: 'byte', text: 'Names need a name server. Which one is the router asking?' },
    ],
    symptom: 'CORE1# ping backup.grid.neon fails with "Unrecognized host". ping 10.0.5.20 works.',
    devices: [
      { id: 'r1', name: 'CORE1', kind: 'router', x: 20, y: 28 },
      { id: 'dns', name: 'DNS', kind: 'server', x: 55, y: 14, ip: '10.0.5.53' },
      { id: 'bk', name: 'BACKUP', kind: 'server', x: 85, y: 40, ip: '10.0.5.20' },
    ],
    links: [
      { a: 'r1', b: 'dns' },
      { a: 'r1', b: 'bk' },
    ],
    trip: ['r1', 'dns', 'r1', 'bk', 'r1'],
    breakAt: 0,
    pingCmd: 'CORE1# ping backup.grid.neon',
    failText: 'Translating "backup.grid.neon"...domain server (10.0.9.53)\n% Unrecognized host or address, or protocol not running.',
    consoles: {
      r1: [
        { cmd: 'show hosts', before: 'Default domain is grid.neon\nName/address lookup uses domain service\nName servers are 10.0.9.53', after: 'Default domain is grid.neon\nName/address lookup uses domain service\nName servers are 10.0.5.53\n\nHost                      Port  Flags      Age Type   Address(es)\nbackup.grid.neon          None  (temp, OK)  0   IP    10.0.5.20' },
        { cmd: 'show running-config | include ip name-server', before: 'ip name-server 10.0.9.53', after: 'ip name-server 10.0.5.53' },
        { cmd: 'ping 10.0.5.53', before: iosPing('10.0.5.53', true) },
        { cmd: 'ping 10.0.9.53', before: iosPing('10.0.9.53', false) },
      ],
    },
    fix: { device: 'r1', context: [], steps: [['ip name-server 10.0.5.53']], logs: [] },
    hints: [
      'Ping by IP works, by name fails: a DNS problem, not routing.',
      'show hosts: the router asks 10.0.9.53, the old server. The DNS box is now 10.0.5.53.',
      'On CORE1: ip name-server 10.0.5.53. (In real life also remove the old one with no ip name-server 10.0.9.53.)',
    ],
    debrief: 'IOS resolves names only with ip domain-lookup (on by default) and a reachable ip name-server. On the server side, A records map names to IPv4, AAAA to IPv6, CNAME is an alias, MX is mail, PTR is reverse, NS names the servers.',
  },
  {
    id: 'lab-snoop-trust',
    title: 'Distrust',
    requires: 'c8-snooping',
    district: 'citadel',
    briefing: [
      { speaker: 'mara', text: 'We turned on DHCP snooping to stop rogue servers. Now nobody gets an address, rogue or not.' },
      { speaker: 'byte', text: 'Snooping trusts no port until you say so. Including the one the real server is behind.' },
    ],
    symptom: 'After enabling DHCP snooping on SW1 for VLAN 30, clients get no address. The DHCP server is up.',
    devices: [
      { id: 'pc', name: 'PC1', kind: 'pc', x: 10, y: 28 },
      { id: 'sw', name: 'SW1', kind: 'switch', x: 45, y: 28 },
      { id: 'r1', name: 'R1', kind: 'router', x: 85, y: 28 },
    ],
    links: [
      { a: 'pc', b: 'sw', lb: 'g0/3' },
      { a: 'sw', b: 'r1', la: 'g0/24', lb: 'DHCP srv' },
    ],
    trip: ['pc', 'sw', 'r1', 'sw', 'pc'],
    breakAt: 3,
    pingCmd: 'C:\\> ipconfig /renew',
    failText: 'unable to contact your DHCP server. Request has timed out.',
    consoles: {
      sw: [
        {
          cmd: 'show ip dhcp snooping',
          before: 'Switch DHCP snooping is enabled\nDHCP snooping is configured on following VLANs:\n30\nInsertion of option 82 is enabled\nInterface                  Trusted    Allow option    Rate limit (pps)\n-----------------------    -------    ------------    ----------------',
          after: 'Switch DHCP snooping is enabled\nDHCP snooping is configured on following VLANs:\n30\nInsertion of option 82 is enabled\nInterface                  Trusted    Allow option    Rate limit (pps)\n-----------------------    -------    ------------    ----------------\nGigabitEthernet0/24        yes        yes             unlimited',
        },
        { cmd: 'show ip dhcp snooping statistics', before: 'Packets Forwarded                                     = 14\nPackets Dropped                                       = 12\nPackets Dropped From untrusted ports                  = 12' },
        { cmd: 'show ip dhcp snooping binding', before: 'MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface\n------------------  ---------------  ----------  -------------  ----  --------------------\nTotal number of bindings: 0', after: 'MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface\n------------------  ---------------  ----------  -------------  ----  --------------------\n00:50:56:8A:30:01   10.30.0.51       86400       dhcp-snooping   30    GigabitEthernet0/3\nTotal number of bindings: 1' },
      ],
    },
    fix: {
      device: 'sw',
      context: ['interface g0/24'],
      steps: [['ip dhcp snooping trust']],
      logs: [],
      traps: [{ match: ['no ip dhcp snooping'], out: '% That switches the protection off for everyone. Keep snooping, and trust only the uplink toward the real server.' }],
    },
    hints: [
      'Discovers go out, but the Offers from the server are dropped. Look at which ports are trusted.',
      'show ip dhcp snooping: no trusted interfaces at all. Offers arriving on Gi0/24 are dropped as if rogue.',
      'On SW1: interface g0/24, ip dhcp snooping trust.',
    ],
    debrief: 'DHCP snooping drops server messages (Offer, Ack) on untrusted ports. Trust only uplinks toward legitimate servers. Its binding table also feeds Dynamic ARP Inspection and IP Source Guard.',
  },
  {
    id: 'lab-acl-direction',
    title: 'Backwards Shield',
    requires: 'c7-acl',
    district: 'citadel',
    briefing: [
      { speaker: 'mara', text: 'Standard ACL 10 should let only the admin PC reach the vault servers. It was applied, and now even the admin is locked out.' },
      { speaker: 'byte', text: 'A standard ACL checks the source address only. Which packets carry the admin\u2019s address, and which direction are they going?' },
    ],
    symptom: 'ADMIN (10.9.9.9) cannot ping VAULT (10.50.0.10). ACL 10 is on R1 Gi0/1, the vault side.',
    devices: [
      { id: 'adm', name: 'ADMIN', kind: 'pc', x: 10, y: 28, ip: '10.9.9.9' },
      { id: 'r1', name: 'R1', kind: 'router', x: 50, y: 28 },
      { id: 'vault', name: 'VAULT', kind: 'server', x: 90, y: 28, ip: '10.50.0.10' },
    ],
    links: [
      { a: 'adm', b: 'r1', lb: 'g0/0' },
      { a: 'r1', b: 'vault', la: 'g0/1' },
    ],
    trip: ['adm', 'r1', 'vault', 'r1', 'adm'],
    breakAt: 3,
    pingCmd: 'C:\\> ping 10.50.0.10',
    failText: timeout(),
    consoles: {
      r1: [
        { cmd: 'show access-lists', before: 'Standard IP access list 10\n    10 permit 10.9.9.9 (0 matches)\n    (implicit deny: 58 matches)', after: 'Standard IP access list 10\n    10 permit 10.9.9.9 (8 matches)' },
        { cmd: 'show ip interface gigabitethernet0/1', before: 'GigabitEthernet0/1 is up, line protocol is up\n  Internet address is 10.50.0.1/24\n  Outgoing access list is not set\n  Inbound  access list is 10', after: 'GigabitEthernet0/1 is up, line protocol is up\n  Internet address is 10.50.0.1/24\n  Outgoing access list is 10\n  Inbound  access list is not set' },
      ],
    },
    fix: {
      device: 'r1',
      context: ['interface g0/1'],
      steps: [['no ip access-group 10 in'], ['ip access-group 10 out']],
      stepLogs: [['(ACL 10 removed from Gi0/1 inbound. The vault is wide open for a moment. Finish the job.)']],
      logs: [],
    },
    hints: [
      'Inbound on Gi0/1 means packets coming FROM the vault. Their source is 10.50.0.10, not the admin.',
      'Replies from the vault hit the implicit deny. The ACL should filter traffic going OUT toward the vault.',
      'On R1: interface g0/1, no ip access-group 10 in, then ip access-group 10 out.',
    ],
    debrief: 'Direction is from the router\u2019s point of view: in = entering that interface, out = leaving it. Standard ACLs match only the source, so place them close to the destination, filtering traffic heading toward it.',
  },
  // ======================= AI Core (domain 5) =======================
  {
    id: 'lab-snmp',
    title: 'Blind Eye',
    requires: 'a4-snmp',
    district: 'aicore',
    briefing: [
      { speaker: 'mara', text: 'The monitoring server shows R1 as "unknown". It polls with SNMPv2c, community GRIDWATCH, read-only.' },
      { speaker: 'byte', text: 'SNMPv2c has one password, the community string. Both sides must say the same word.' },
    ],
    symptom: 'NMS (10.0.0.50) polls R1 with community GRIDWATCH and gets no answer.',
    devices: [
      { id: 'nms', name: 'NMS', kind: 'server', x: 15, y: 28, ip: '10.0.0.50' },
      { id: 'r1', name: 'R1', kind: 'router', x: 75, y: 28, ip: '10.0.0.1' },
    ],
    links: [{ a: 'nms', b: 'r1', lb: 'g0/0' }],
    trip: ['nms', 'r1', 'nms'],
    breakAt: 1,
    pingCmd: '$ snmpwalk -v2c -c GRIDWATCH 10.0.0.1 sysName',
    failText: 'Timeout: No Response from 10.0.0.1',
    consoles: {
      r1: [
        { cmd: 'show running-config | include snmp', before: 'snmp-server community public RO\nsnmp-server location Highway-Rack-3', after: 'snmp-server community public RO\nsnmp-server community GRIDWATCH RO\nsnmp-server location Highway-Rack-3' },
        { cmd: 'show snmp', before: 'Chassis: FTX1234A0BC\n0 SNMP packets input\n    14 Bad SNMP version errors\n    37 Unknown community name\n    0 Get-request PDUs', after: 'Chassis: FTX1234A0BC\n12 SNMP packets input\n    14 Bad SNMP version errors\n    37 Unknown community name\n    12 Get-request PDUs' },
      ],
    },
    fix: {
      device: 'r1',
      context: [],
      steps: [['snmp-server community GRIDWATCH ro']],
      logs: [],
      traps: [{ match: ['snmp-server community GRIDWATCH rw'], out: '% The NMS only reads. RW would let anyone with the string change config. Use RO.' }],
    },
    hints: [
      'show snmp: the router is counting "Unknown community name" errors.',
      'R1 only knows the community "public". The NMS uses GRIDWATCH.',
      'On R1: snmp-server community GRIDWATCH ro. (Then remove "public": it is the first string attackers try.)',
    ],
    debrief: 'Managers poll agents on UDP 161; agents send traps and informs to UDP 162. v2c community strings travel in clear text, so prefer SNMPv3 with authPriv. Never leave "public" configured.',
  },
  {
    id: 'lab-syslog-level',
    title: 'Selective Hearing',
    requires: 'a6-syslog',
    district: 'aicore',
    briefing: [
      { speaker: 'mara', text: 'The log server sees errors from R1 but never the interface up/down messages. Those are what the AI agent watches.' },
      { speaker: 'byte', text: 'Each message has a severity, 0 to 7. The router only forwards up to a chosen level.' },
    ],
    symptom: 'Syslog server 10.0.0.60 gets level 3 messages from R1, but no %LINEPROTO-5-UPDOWN messages.',
    devices: [
      { id: 'r1', name: 'R1', kind: 'router', x: 25, y: 28 },
      { id: 'log', name: 'SYSLOG', kind: 'server', x: 78, y: 28, ip: '10.0.0.60' },
    ],
    links: [{ a: 'r1', b: 'log', la: 'g0/0' }],
    trip: ['r1', 'log'],
    breakAt: 0,
    pingCmd: 'R1# flap Gi0/2, check the log server',
    failText: 'Not sent to 10.0.0.60: severity 5 is above trap level 3 (errors).',
    consoles: {
      r1: [
        { cmd: 'show logging', before: 'Syslog logging: enabled\n    Console logging: level debugging, 31 messages logged\n    Buffer logging:  level debugging, 31 messages logged\n    Trap logging: level errors, 6 message lines logged\n        Logging to 10.0.0.60  (udp port 514, audit disabled, link up), 6 message lines logged', after: 'Syslog logging: enabled\n    Console logging: level debugging, 33 messages logged\n    Buffer logging:  level debugging, 33 messages logged\n    Trap logging: level notifications, 8 message lines logged\n        Logging to 10.0.0.60  (udp port 514, audit disabled, link up), 8 message lines logged' },
        { cmd: 'show running-config | include logging', before: 'logging trap errors\nlogging host 10.0.0.60', after: 'logging trap notifications\nlogging host 10.0.0.60' },
      ],
    },
    fix: {
      device: 'r1',
      context: [],
      steps: [['logging trap notifications', 'logging trap 5', 'logging trap informational', 'logging trap 6', 'logging trap debugging', 'logging trap 7']],
      logs: [],
      traps: [{ match: ['logging trap warnings', 'logging trap 4'], out: '% Warnings is level 4. UPDOWN is level 5 (notifications), so it would still be filtered.' }],
    },
    hints: [
      'In %LINEPROTO-5-UPDOWN the 5 is the severity. What level does R1 send to the server?',
      'show logging: Trap logging: level errors (3). Levels 4 to 7 are filtered.',
      'On R1: logging trap notifications (level 5).',
    ],
    debrief: 'logging trap N sends severity N and everything more severe (lower numbers). 0 emergency, 1 alert, 2 critical, 3 error, 4 warning, 5 notification, 6 informational, 7 debugging. Message format: %FACILITY-SEVERITY-MNEMONIC.',
  },
]
