import type { Lab } from '../game/types'

// Troubleshooting labs: a broken network, live consoles, one fault to find and fix.
// Output is trimmed real IOS output, so it reads like the exam and the job.

export const pad = (s: string, n: number) => s.padEnd(n)

/** show ip interface brief */
export function ipib(rows: [string, string, string, string][]) {
  return [
    'Interface              IP-Address      OK? Method Status                Protocol',
    ...rows.map(([i, ip, st, pr]) => `${pad(i, 23)}${pad(ip, 16)}YES ${pad(ip === 'unassigned' ? 'unset' : 'manual', 7)}${pad(st, 22)}${pr}`),
  ].join('\n')
}

const CODES = 'Codes: L - local, C - connected, S - static, O - OSPF\n       * - candidate default\n'

export function routes(lines: string[], gw = 'Gateway of last resort is not set') {
  return `${CODES}\n${gw}\n\n${lines.join('\n')}`
}

export const pcIp = (ip: string, mask: string, gw: string) =>
  `Ethernet adapter Ethernet:\n\n   IPv4 Address. . . . . . . . . . . : ${ip}\n   Subnet Mask . . . . . . . . . . . : ${mask}\n   Default Gateway . . . . . . . . . : ${gw}`

export const timeout = (n = 4) => Array(n).fill('Request timed out.').join('\n')

export const SHUT_LOGS = (ifc: string) => [
  `%LINK-3-UPDOWN: Interface ${ifc}, changed state to up`,
  `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${ifc}, changed state to up`,
]

export const baseLabs: Lab[] = [
  // ---------------- Undercity ----------------
  {
    id: 'lab-dark-port',
    title: 'Dark Port',
    requires: 'u2-cables',
    district: 'undercity',
    briefing: [
      { speaker: 'mara', text: 'The clinic PC cannot reach the records server. The cables check out. Something on the router is dark.' },
      { speaker: 'byte', text: 'Tap a device to open its console. Look before you touch: show commands first.' },
    ],
    symptom: 'PC1 cannot ping the records server 10.0.2.10.',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 10, y: 28, ip: '10.0.1.10' },
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 33, y: 28 },
      { id: 'r1', name: 'R1', kind: 'router', x: 60, y: 28 },
      { id: 'srv', name: 'RECORDS', kind: 'server', x: 88, y: 28, ip: '10.0.2.10' },
    ],
    links: [
      { a: 'pc1', b: 'sw1' },
      { a: 'sw1', b: 'r1', lb: 'g0/0' },
      { a: 'r1', b: 'srv', la: 'g0/1' },
    ],
    trip: ['pc1', 'sw1', 'r1', 'srv', 'r1', 'sw1', 'pc1'],
    breakAt: 2,
    pingCmd: 'C:\\> ping 10.0.2.10',
    failText: 'Reply from 10.0.1.1: Destination host unreachable.\nReply from 10.0.1.1: Destination host unreachable.',
    consoles: {
      pc1: [{ cmd: 'ipconfig', before: pcIp('10.0.1.10', '255.255.255.0', '10.0.1.1') }],
      r1: [
        {
          cmd: 'show ip interface brief',
          before: ipib([
            ['GigabitEthernet0/0', '10.0.1.1', 'up', 'up'],
            ['GigabitEthernet0/1', '10.0.2.1', 'administratively down', 'down'],
          ]),
          after: ipib([
            ['GigabitEthernet0/0', '10.0.1.1', 'up', 'up'],
            ['GigabitEthernet0/1', '10.0.2.1', 'up', 'up'],
          ]),
        },
        {
          cmd: 'show ip route',
          before: routes(['      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks', 'C        10.0.1.0/24 is directly connected, GigabitEthernet0/0', 'L        10.0.1.1/32 is directly connected, GigabitEthernet0/0']),
          after: routes([
            '      10.0.0.0/8 is variably subnetted, 4 subnets, 2 masks',
            'C        10.0.1.0/24 is directly connected, GigabitEthernet0/0',
            'L        10.0.1.1/32 is directly connected, GigabitEthernet0/0',
            'C        10.0.2.0/24 is directly connected, GigabitEthernet0/1',
            'L        10.0.2.1/32 is directly connected, GigabitEthernet0/1',
          ]),
        },
        {
          cmd: 'show running-config interface gigabitethernet0/1',
          before: 'interface GigabitEthernet0/1\n ip address 10.0.2.1 255.255.255.0\n shutdown\nend',
          after: 'interface GigabitEthernet0/1\n ip address 10.0.2.1 255.255.255.0\nend',
        },
      ],
      sw1: [
        {
          cmd: 'show interfaces status',
          before: 'Port      Name   Status       Vlan  Duplex  Speed Type\nGi0/1            connected    1     a-full  a-1000 10/100/1000BaseTX\nGi0/2            connected    1     a-full  a-1000 10/100/1000BaseTX',
        },
      ],
    },
    fix: {
      device: 'r1',
      context: ['interface g0/1'],
      steps: [['no shutdown']],
      logs: SHUT_LOGS('GigabitEthernet0/1'),
    },
    hints: [
      'The router answers with "unreachable". So the PC reaches R1, and R1 does not know a way on. Which of its interfaces is not up?',
      'show ip interface brief on R1. "administratively down" means someone typed shutdown.',
      'On R1: configure terminal, interface g0/1, no shutdown.',
    ],
    debrief: '"administratively down" = shut by config. "down/down" with no shutdown = a cable or the far end. A dead interface also removes its connected route, which is why R1 replied unreachable.',
  },
  {
    id: 'lab-lost-clerk',
    title: 'The Lost Clerk',
    requires: 'u6-dhcp',
    district: 'undercity',
    briefing: [
      { speaker: 'mara', text: 'New terminals in the hostel get 169.254 addresses. The DHCP server is fine, it is in the server room two hops away.' },
      { speaker: 'byte', text: '169.254 means the PC asked for an address and nobody answered. Who was supposed to carry the question?' },
    ],
    symptom: 'PC1 gets 169.254.12.7 instead of an address from the DHCP server 10.0.0.10.',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 10, y: 28 },
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 33, y: 28 },
      { id: 'r1', name: 'R1', kind: 'router', x: 60, y: 28 },
      { id: 'dhcp', name: 'DHCP', kind: 'server', x: 88, y: 28, ip: '10.0.0.10' },
    ],
    links: [
      { a: 'pc1', b: 'sw1' },
      { a: 'sw1', b: 'r1', lb: 'g0/0' },
      { a: 'r1', b: 'dhcp', la: 'g0/1' },
    ],
    trip: ['pc1', 'sw1', 'r1', 'dhcp', 'r1', 'sw1', 'pc1'],
    breakAt: 2,
    pingCmd: 'C:\\> ipconfig /renew',
    failText: 'An error occurred while renewing interface Ethernet : unable to contact your DHCP server. Request has timed out.',
    consoles: {
      pc1: [
        {
          cmd: 'ipconfig',
          before: `Ethernet adapter Ethernet:\n\n   Autoconfiguration IPv4 Address. . : 169.254.12.7\n   Subnet Mask . . . . . . . . . . . : 255.255.0.0\n   Default Gateway . . . . . . . . . :`,
          after: pcIp('10.1.1.50', '255.255.255.0', '10.1.1.1'),
        },
      ],
      r1: [
        {
          cmd: 'show ip interface brief',
          before: ipib([
            ['GigabitEthernet0/0', '10.1.1.1', 'up', 'up'],
            ['GigabitEthernet0/1', '10.0.0.1', 'up', 'up'],
          ]),
        },
        {
          cmd: 'show running-config interface gigabitethernet0/0',
          before: 'interface GigabitEthernet0/0\n description HOSTEL-LAN\n ip address 10.1.1.1 255.255.255.0\nend',
          after: 'interface GigabitEthernet0/0\n description HOSTEL-LAN\n ip address 10.1.1.1 255.255.255.0\n ip helper-address 10.0.0.10\nend',
        },
        {
          cmd: 'show running-config interface gigabitethernet0/1',
          before: 'interface GigabitEthernet0/1\n description SERVER-ROOM\n ip address 10.0.0.1 255.255.255.0\nend',
        },
        { cmd: 'ping 10.0.0.10', before: "Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to 10.0.0.10, timeout is 2 seconds:\n!!!!!\nSuccess rate is 100 percent (5/5)" },
      ],
    },
    fix: {
      device: 'r1',
      context: ['interface g0/0'],
      steps: [['ip helper-address 10.0.0.10']],
      logs: [],
      traps: [],
    },
    hints: [
      'A DHCP Discover is a broadcast. Routers do not forward broadcasts. Unless...',
      'R1 needs to relay DHCP. The relay goes on the interface where the clients are, pointing at the server.',
      'On R1: configure terminal, interface g0/0, ip helper-address 10.0.0.10.',
    ],
    debrief: 'ip helper-address turns the client broadcast into a unicast to the server. It goes on the client-facing interface, and the server must have a pool for that subnet (here 10.1.1.0/24).',
  },
  // ---------------- Market ----------------
  {
    id: 'lab-wrong-stall',
    title: 'Wrong Stall',
    requires: 'm1-vlans',
    district: 'market',
    briefing: [
      { speaker: 'mara', text: 'Two vendor terminals on the same switch, same subnet, and they cannot see each other. Somebody moved a cable this morning.' },
      { speaker: 'byte', text: 'Same subnet is supposed to mean same VLAN. Is it?' },
    ],
    symptom: 'PC1 (10.10.10.21) cannot ping PC2 (10.10.10.22). Both should be in VLAN 10, SALES.',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 14, y: 38, ip: '10.10.10.21' },
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 50, y: 18 },
      { id: 'pc2', name: 'PC2', kind: 'pc', x: 86, y: 38, ip: '10.10.10.22' },
    ],
    links: [
      { a: 'pc1', b: 'sw1', lb: 'g0/1' },
      { a: 'sw1', b: 'pc2', la: 'g0/2' },
    ],
    trip: ['pc1', 'sw1', 'pc2', 'sw1', 'pc1'],
    breakAt: 1,
    pingCmd: 'C:\\> ping 10.10.10.22',
    failText: timeout(),
    consoles: {
      pc1: [{ cmd: 'ipconfig', before: pcIp('10.10.10.21', '255.255.255.0', '10.10.10.1') }],
      pc2: [{ cmd: 'ipconfig', before: pcIp('10.10.10.22', '255.255.255.0', '10.10.10.1') }],
      sw1: [
        {
          cmd: 'show vlan brief',
          before:
            'VLAN Name                             Status    Ports\n---- -------------------------------- --------- -------------------------------\n1    default                          active    Gi0/3, Gi0/4, Gi0/5, Gi0/6\n10   SALES                            active    Gi0/1\n20   SECURITY                         active    Gi0/2',
          after:
            'VLAN Name                             Status    Ports\n---- -------------------------------- --------- -------------------------------\n1    default                          active    Gi0/3, Gi0/4, Gi0/5, Gi0/6\n10   SALES                            active    Gi0/1, Gi0/2\n20   SECURITY                         active',
        },
        {
          cmd: 'show interfaces gigabitethernet0/2 switchport',
          before: 'Name: Gi0/2\nSwitchport: Enabled\nAdministrative Mode: static access\nOperational Mode: static access\nAccess Mode VLAN: 20 (SECURITY)',
          after: 'Name: Gi0/2\nSwitchport: Enabled\nAdministrative Mode: static access\nOperational Mode: static access\nAccess Mode VLAN: 10 (SALES)',
        },
        {
          cmd: 'show mac address-table',
          before: '          Mac Address Table\n-------------------------------------------\nVlan    Mac Address       Type        Ports\n----    -----------       --------    -----\n  10    0050.7966.6821    DYNAMIC     Gi0/1\n  20    0050.7966.6822    DYNAMIC     Gi0/2',
          after: '          Mac Address Table\n-------------------------------------------\nVlan    Mac Address       Type        Ports\n----    -----------       --------    -----\n  10    0050.7966.6821    DYNAMIC     Gi0/1\n  10    0050.7966.6822    DYNAMIC     Gi0/2',
        },
      ],
    },
    fix: {
      device: 'sw1',
      context: ['interface g0/2'],
      steps: [['switchport access vlan 10']],
      logs: [],
    },
    hints: [
      'A switch only forwards a frame inside its VLAN. Check which VLAN each port is in.',
      'show vlan brief: Gi0/2 is sitting in VLAN 20.',
      'On SW1: configure terminal, interface g0/2, switchport access vlan 10.',
    ],
    debrief: 'Same subnet, different VLAN = no connectivity, because the ARP broadcast never leaves VLAN 20. show vlan brief and show interfaces switchport are your first two checks.',
  },
  {
    id: 'lab-blocked-freight',
    title: 'Blocked Freight',
    requires: 'm2-trunks',
    district: 'market',
    briefing: [
      { speaker: 'mara', text: 'Security cams in VLAN 20 work on the east switch but not across the trunk to the west switch. VLAN 10 is fine.' },
      { speaker: 'byte', text: 'One VLAN crosses, the other does not. The trunk has a guest list.' },
    ],
    symptom: 'CAM1 (VLAN 20, on SW1) cannot reach NVR (VLAN 20, on SW2). VLAN 10 works across the same trunk.',
    devices: [
      { id: 'cam', name: 'CAM1', kind: 'pc', x: 10, y: 40, ip: '10.20.0.11' },
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 34, y: 18 },
      { id: 'sw2', name: 'SW2', kind: 'switch', x: 66, y: 18 },
      { id: 'nvr', name: 'NVR', kind: 'server', x: 90, y: 40, ip: '10.20.0.50' },
    ],
    links: [
      { a: 'cam', b: 'sw1', lb: 'g0/3' },
      { a: 'sw1', b: 'sw2', la: 'g0/24', lb: 'g0/24' },
      { a: 'sw2', b: 'nvr', la: 'g0/7' },
    ],
    trip: ['cam', 'sw1', 'sw2', 'nvr', 'sw2', 'sw1', 'cam'],
    breakAt: 1,
    pingCmd: 'C:\\> ping 10.20.0.50',
    failText: timeout(),
    consoles: {
      cam: [{ cmd: 'ipconfig', before: pcIp('10.20.0.11', '255.255.255.0', '10.20.0.1') }],
      sw1: [
        {
          cmd: 'show interfaces trunk',
          before:
            'Port        Mode             Encapsulation  Status        Native vlan\nGi0/24      on               802.1q         trunking      1\n\nPort        Vlans allowed on trunk\nGi0/24      10\n\nPort        Vlans allowed and active in management domain\nGi0/24      10\n\nPort        Vlans in spanning tree forwarding state and not pruned\nGi0/24      10',
          after:
            'Port        Mode             Encapsulation  Status        Native vlan\nGi0/24      on               802.1q         trunking      1\n\nPort        Vlans allowed on trunk\nGi0/24      10,20\n\nPort        Vlans allowed and active in management domain\nGi0/24      10,20\n\nPort        Vlans in spanning tree forwarding state and not pruned\nGi0/24      10,20',
        },
        {
          cmd: 'show vlan brief',
          before:
            'VLAN Name                             Status    Ports\n---- -------------------------------- --------- -------------------------------\n1    default                          active    Gi0/5, Gi0/6\n10   VENDORS                          active    Gi0/1, Gi0/2\n20   CAMERAS                          active    Gi0/3, Gi0/4',
        },
        {
          cmd: 'show running-config interface gigabitethernet0/24',
          before: 'interface GigabitEthernet0/24\n switchport trunk allowed vlan 10\n switchport mode trunk\n switchport nonegotiate\nend',
          after: 'interface GigabitEthernet0/24\n switchport trunk allowed vlan 10,20\n switchport mode trunk\n switchport nonegotiate\nend',
        },
      ],
      sw2: [
        {
          cmd: 'show interfaces trunk',
          before:
            'Port        Mode             Encapsulation  Status        Native vlan\nGi0/24      on               802.1q         trunking      1\n\nPort        Vlans allowed on trunk\nGi0/24      1-4094\n\nPort        Vlans allowed and active in management domain\nGi0/24      1,10,20\n\nPort        Vlans in spanning tree forwarding state and not pruned\nGi0/24      1,10',
          after:
            'Port        Mode             Encapsulation  Status        Native vlan\nGi0/24      on               802.1q         trunking      1\n\nPort        Vlans allowed on trunk\nGi0/24      1-4094\n\nPort        Vlans allowed and active in management domain\nGi0/24      1,10,20\n\nPort        Vlans in spanning tree forwarding state and not pruned\nGi0/24      1,10,20',
        },
        {
          cmd: 'show vlan brief',
          before:
            'VLAN Name                             Status    Ports\n---- -------------------------------- --------- -------------------------------\n1    default                          active    Gi0/1, Gi0/2\n10   VENDORS                          active    Gi0/5, Gi0/6\n20   CAMERAS                          active    Gi0/7',
        },
      ],
    },
    fix: {
      device: 'sw1',
      context: ['interface g0/24'],
      steps: [['switchport trunk allowed vlan add 20', 'switchport trunk allowed vlan 10,20', 'switchport trunk allowed vlan 20,10']],
      logs: [],
      traps: [
        {
          match: ['switchport trunk allowed vlan 20'],
          out: '% Careful: without "add" that REPLACES the list. VLAN 10 would lose the trunk and every vendor goes dark. Not applied. Use: switchport trunk allowed vlan add 20',
        },
      ],
    },
    hints: [
      'VLAN 10 crosses, VLAN 20 does not, on the same cable. So the cable and the trunk are up. Which VLANs is the trunk letting through?',
      'show interfaces trunk on SW1: only VLAN 10 is allowed on Gi0/24.',
      'On SW1: configure terminal, interface g0/24, switchport trunk allowed vlan add 20.',
    ],
    debrief: 'switchport trunk allowed vlan X replaces the whole list; add, remove and except change it. In the real world, forgetting "add" is a classic outage. Both ends of a trunk should allow the same VLANs.',
  },
  // ---------------- Highway ----------------
  {
    id: 'lab-one-way',
    title: 'One-Way Street',
    requires: 'h3-static',
    district: 'highway',
    briefing: [
      { speaker: 'mara', text: 'Couriers on the east net can reach the depot server... or so R1 says. The pings never come back.' },
      { speaker: 'byte', text: 'Packets need a road there AND a road back. Check both routers.' },
    ],
    symptom: 'PC1 (192.168.1.10) cannot ping the depot server 192.168.2.10.',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 8, y: 28, ip: '192.168.1.10' },
      { id: 'r1', name: 'R1', kind: 'router', x: 34, y: 28 },
      { id: 'r2', name: 'R2', kind: 'router', x: 64, y: 28 },
      { id: 'srv', name: 'DEPOT', kind: 'server', x: 92, y: 28, ip: '192.168.2.10' },
    ],
    links: [
      { a: 'pc1', b: 'r1', lb: 'g0/0' },
      { a: 'r1', b: 'r2', la: 'g0/1', lb: 'g0/0' },
      { a: 'r2', b: 'srv', la: 'g0/1' },
    ],
    trip: ['pc1', 'r1', 'r2', 'srv', 'r2', 'r1', 'pc1'],
    breakAt: 4,
    pingCmd: 'C:\\> ping 192.168.2.10',
    failText: timeout(),
    consoles: {
      pc1: [{ cmd: 'ipconfig', before: pcIp('192.168.1.10', '255.255.255.0', '192.168.1.1') }],
      r1: [
        {
          cmd: 'show ip route',
          before: routes([
            '      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks',
            'C        10.0.12.0/30 is directly connected, GigabitEthernet0/1',
            'L        10.0.12.1/32 is directly connected, GigabitEthernet0/1',
            '      192.168.1.0/24 is variably subnetted, 2 subnets, 2 masks',
            'C        192.168.1.0/24 is directly connected, GigabitEthernet0/0',
            'L        192.168.1.1/32 is directly connected, GigabitEthernet0/0',
            'S     192.168.2.0/24 [1/0] via 10.0.12.2',
          ]),
        },
        {
          cmd: 'show ip interface brief',
          before: ipib([
            ['GigabitEthernet0/0', '192.168.1.1', 'up', 'up'],
            ['GigabitEthernet0/1', '10.0.12.1', 'up', 'up'],
          ]),
        },
      ],
      r2: [
        {
          cmd: 'show ip route',
          before: routes([
            '      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks',
            'C        10.0.12.0/30 is directly connected, GigabitEthernet0/0',
            'L        10.0.12.2/32 is directly connected, GigabitEthernet0/0',
            '      192.168.2.0/24 is variably subnetted, 2 subnets, 2 masks',
            'C        192.168.2.0/24 is directly connected, GigabitEthernet0/1',
            'L        192.168.2.1/32 is directly connected, GigabitEthernet0/1',
          ]),
          after: routes([
            '      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks',
            'C        10.0.12.0/30 is directly connected, GigabitEthernet0/0',
            'L        10.0.12.2/32 is directly connected, GigabitEthernet0/0',
            'S     192.168.1.0/24 [1/0] via 10.0.12.1',
            '      192.168.2.0/24 is variably subnetted, 2 subnets, 2 masks',
            'C        192.168.2.0/24 is directly connected, GigabitEthernet0/1',
            'L        192.168.2.1/32 is directly connected, GigabitEthernet0/1',
          ]),
        },
        {
          cmd: 'show ip interface brief',
          before: ipib([
            ['GigabitEthernet0/0', '10.0.12.2', 'up', 'up'],
            ['GigabitEthernet0/1', '192.168.2.1', 'up', 'up'],
          ]),
        },
      ],
    },
    fix: {
      device: 'r2',
      context: [],
      steps: [
        [
          'ip route 192.168.1.0 255.255.255.0 10.0.12.1',
          'ip route 192.168.1.0 255.255.255.0 g0/0 10.0.12.1',
          'ip route 192.168.1.0 255.255.255.0 g0/0',
        ],
      ],
      logs: [],
      traps: [
        {
          match: ['ip route 192.168.1.0 255.255.255.0 10.0.12.2'],
          out: '% 10.0.12.2 is R2 itself. The next hop must be the neighbor, R1 (10.0.12.1).',
        },
        {
          match: ['ip route 192.168.1.0 255.255.255.0 192.168.1.1'],
          out: '% R2 cannot reach 192.168.1.1 directly. The next hop must be on a connected network: R1 at 10.0.12.1.',
        },
      ],
    },
    hints: [
      'The request gets all the way to the server. The reply has to get back to 192.168.1.0/24. Who would carry it?',
      'show ip route on R2: there is no route to 192.168.1.0/24.',
      'On R2: configure terminal, ip route 192.168.1.0 255.255.255.0 10.0.12.1.',
    ],
    debrief: 'Routing is per direction. Every router on the path needs a route to the destination AND the return path needs routes back to the source. When a ping times out (not unreachable), suspect the way back.',
  },
  {
    id: 'lab-silent-neighbors',
    title: 'Silent Neighbors',
    requires: 'h6-ospf-config',
    district: 'highway',
    briefing: [
      { speaker: 'mara', text: 'We brought up OSPF between the two hubs. Hellos are flying, but the routers refuse to be friends.' },
      { speaker: 'byte', text: 'OSPF is picky. A list of things must match before two routers trust each other.' },
    ],
    symptom: 'R1 and R2 never become OSPF neighbors, so PC1 (10.1.1.10) cannot reach SRV (10.2.2.10).',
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
    failText: 'Reply from 10.1.1.1: Destination host unreachable.\nReply from 10.1.1.1: Destination host unreachable.',
    consoles: {
      r1: [
        {
          cmd: 'show ip ospf neighbor',
          before: '',
          after: 'Neighbor ID     Pri   State           Dead Time   Address         Interface\n2.2.2.2           1   FULL/DR         00:00:36    10.0.12.2       GigabitEthernet0/0',
        },
        {
          cmd: 'show ip ospf interface brief',
          before: 'Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C\nGi0/1        1     0               10.1.1.1/24        1     DR    0/0\nGi0/0        1     0               10.0.12.1/30       1     DR    0/0',
          after: 'Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C\nGi0/1        1     0               10.1.1.1/24        1     DR    0/0\nGi0/0        1     0               10.0.12.1/30       1     BDR   1/1',
        },
        {
          cmd: 'show logging',
          before:
            '%OSPF-4-ERRRCV: Received invalid packet: mismatched area ID from backbone area must be virtual-link but not found from 10.0.12.2, GigabitEthernet0/0\n%OSPF-4-ERRRCV: Received invalid packet: mismatched area ID from backbone area must be virtual-link but not found from 10.0.12.2, GigabitEthernet0/0',
          after: '%OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on GigabitEthernet0/0 from LOADING to FULL, Loading Done',
        },
        {
          cmd: 'show ip route ospf',
          before: '',
          after: '      10.0.0.0/8 is variably subnetted, 5 subnets, 3 masks\nO        10.2.2.0/24 [110/2] via 10.0.12.2, 00:00:04, GigabitEthernet0/0',
        },
      ],
      r2: [
        {
          cmd: 'show ip ospf neighbor',
          before: '',
          after: 'Neighbor ID     Pri   State           Dead Time   Address         Interface\n1.1.1.1           1   FULL/BDR        00:00:33    10.0.12.1       GigabitEthernet0/0',
        },
        {
          cmd: 'show ip ospf interface brief',
          before: 'Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C\nGi0/1        1     0               10.2.2.1/24        1     DR    0/0\nGi0/0        1     1               10.0.12.2/30       1     DR    0/0',
          after: 'Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C\nGi0/1        1     0               10.2.2.1/24        1     DR    0/0\nGi0/0        1     0               10.0.12.2/30       1     DR    1/1',
        },
        {
          cmd: 'show running-config interface gigabitethernet0/0',
          before: 'interface GigabitEthernet0/0\n ip address 10.0.12.2 255.255.255.252\n ip ospf 1 area 1\nend',
          after: 'interface GigabitEthernet0/0\n ip address 10.0.12.2 255.255.255.252\n ip ospf 1 area 0\nend',
        },
      ],
    },
    fix: {
      device: 'r2',
      context: ['interface g0/0'],
      steps: [['ip ospf 1 area 0']],
      logs: ['%OSPF-5-ADJCHG: Process 1, Nbr 1.1.1.1 on GigabitEthernet0/0 from LOADING to FULL, Loading Done'],
    },
    hints: [
      'Neighbors must match: area, subnet, hello/dead timers, authentication. Compare the two ends of the 10.0.12.0/30 link.',
      'show ip ospf interface brief on both routers. Look at the Area column for Gi0/0.',
      'On R2: configure terminal, interface g0/0, ip ospf 1 area 0.',
    ],
    debrief: 'An area mismatch stops the adjacency cold: no neighbor at all, and R1 logs "mismatched area ID". Other killers: different subnet, hello/dead timers, authentication, or stub flags. An MTU mismatch gets stuck in ExStart/Exchange instead.',
  },
  // ---------------- Citadel ----------------
  {
    id: 'lab-masks',
    title: 'Masks Off',
    requires: 'c4-nat',
    district: 'citadel',
    briefing: [
      { speaker: 'mara', text: 'The Citadel staff LAN lost the Internet after the router swap. The NAT rule is there. The ISP link is up.' },
      { speaker: 'byte', text: 'NAT only translates traffic that goes from an inside interface to an outside one. Who is inside?' },
    ],
    symptom: 'PC1 (192.168.1.10) cannot ping 8.8.8.8. R1 is the edge router doing PAT.',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 8, y: 28, ip: '192.168.1.10' },
      { id: 'r1', name: 'R1', kind: 'router', x: 40, y: 28 },
      { id: 'isp', name: 'ISP', kind: 'cloud', x: 70, y: 28 },
      { id: 'dns', name: '8.8.8.8', kind: 'server', x: 93, y: 28, ip: '8.8.8.8' },
    ],
    links: [
      { a: 'pc1', b: 'r1', lb: 'g0/0' },
      { a: 'r1', b: 'isp', la: 'g0/1' },
      { a: 'isp', b: 'dns' },
    ],
    trip: ['pc1', 'r1', 'isp', 'dns', 'isp', 'r1', 'pc1'],
    breakAt: 2,
    pingCmd: 'C:\\> ping 8.8.8.8',
    failText: timeout(),
    consoles: {
      r1: [
        {
          cmd: 'show ip nat translations',
          before: '',
          after:
            'Pro Inside global         Inside local          Outside local         Outside global\nicmp 198.51.100.2:1      192.168.1.10:1        8.8.8.8:1             8.8.8.8:1',
        },
        {
          cmd: 'show ip nat statistics',
          before:
            'Total active translations: 0 (0 static, 0 dynamic; 0 extended)\nOutside interfaces:\n  GigabitEthernet0/1\nInside interfaces:\n\nHits: 0  Misses: 0\nDynamic mappings:\n-- Inside Source\n[Id: 1] access-list 1 interface GigabitEthernet0/1 refcount 0',
          after:
            'Total active translations: 1 (0 static, 1 dynamic; 1 extended)\nOutside interfaces:\n  GigabitEthernet0/1\nInside interfaces:\n  GigabitEthernet0/0\nHits: 4  Misses: 1\nDynamic mappings:\n-- Inside Source\n[Id: 1] access-list 1 interface GigabitEthernet0/1 refcount 1',
        },
        {
          cmd: 'show running-config',
          before:
            'interface GigabitEthernet0/0\n ip address 192.168.1.1 255.255.255.0\n!\ninterface GigabitEthernet0/1\n ip address 198.51.100.2 255.255.255.252\n ip nat outside\n!\nip nat inside source list 1 interface GigabitEthernet0/1 overload\nip route 0.0.0.0 0.0.0.0 198.51.100.1\n!\naccess-list 1 permit 192.168.1.0 0.0.0.255',
          after:
            'interface GigabitEthernet0/0\n ip address 192.168.1.1 255.255.255.0\n ip nat inside\n!\ninterface GigabitEthernet0/1\n ip address 198.51.100.2 255.255.255.252\n ip nat outside\n!\nip nat inside source list 1 interface GigabitEthernet0/1 overload\nip route 0.0.0.0 0.0.0.0 198.51.100.1\n!\naccess-list 1 permit 192.168.1.0 0.0.0.255',
        },
        {
          cmd: 'show ip interface brief',
          before: ipib([
            ['GigabitEthernet0/0', '192.168.1.1', 'up', 'up'],
            ['GigabitEthernet0/1', '198.51.100.2', 'up', 'up'],
          ]),
        },
      ],
      pc1: [{ cmd: 'ipconfig', before: pcIp('192.168.1.10', '255.255.255.0', '192.168.1.1') }],
    },
    fix: {
      device: 'r1',
      context: ['interface g0/0'],
      steps: [['ip nat inside']],
      logs: [],
      traps: [
        { match: ['ip nat outside'], out: '% g0/0 faces the staff LAN. That is the inside, not the outside.' },
      ],
    },
    hints: [
      'The ISP throws away packets from private 192.168.x.x sources. So R1 is not translating. Why not?',
      'show ip nat statistics: there is an outside interface, but the inside list is empty.',
      'On R1: configure terminal, interface g0/0, ip nat inside.',
    ],
    debrief: 'NAT needs three things: ip nat inside on the LAN side, ip nat outside on the WAN side, and a rule (here PAT with overload) whose ACL matches the inside hosts. show ip nat statistics shows all three at a glance.',
  },
  {
    id: 'lab-overzealous',
    title: 'Overzealous Guard',
    requires: 'c7-acl',
    district: 'citadel',
    briefing: [
      { speaker: 'mara', text: 'The portal moved to HTTPS last night. Now nobody can log in. Old HTTP links still load the "we moved" page.' },
      { speaker: 'byte', text: 'Something lets port 80 through and stops 443. ACLs read top to bottom, first match wins.' },
    ],
    symptom: 'Staff on 10.1.1.0/24 cannot open https://10.2.2.10. http://10.2.2.10 still works.',
    devices: [
      { id: 'pc1', name: 'PC1', kind: 'pc', x: 8, y: 28, ip: '10.1.1.10' },
      { id: 'r1', name: 'R1', kind: 'router', x: 48, y: 28 },
      { id: 'web', name: 'PORTAL', kind: 'server', x: 90, y: 28, ip: '10.2.2.10' },
    ],
    links: [
      { a: 'pc1', b: 'r1', lb: 'g0/0' },
      { a: 'r1', b: 'web', la: 'g0/1' },
    ],
    trip: ['pc1', 'r1', 'web', 'r1', 'pc1'],
    breakAt: 1,
    pingCmd: 'C:\\> curl https://10.2.2.10',
    failText: 'curl: (28) Failed to connect to 10.2.2.10 port 443: Timed out',
    consoles: {
      r1: [
        {
          cmd: 'show access-lists',
          before: 'Extended IP access list 110\n    10 permit tcp 10.1.1.0 0.0.0.255 host 10.2.2.10 eq www (412 matches)\n    20 deny ip any any (97 matches)',
          after:
            'Extended IP access list 110\n    10 permit tcp 10.1.1.0 0.0.0.255 host 10.2.2.10 eq www (412 matches)\n    15 permit tcp 10.1.1.0 0.0.0.255 host 10.2.2.10 eq 443 (6 matches)\n    20 deny ip any any (97 matches)',
        },
        {
          cmd: 'show ip interface gigabitethernet0/0',
          before: 'GigabitEthernet0/0 is up, line protocol is up\n  Internet address is 10.1.1.1/24\n  Outgoing Common access list is not set\n  Outgoing access list is not set\n  Inbound Common access list is not set\n  Inbound  access list is 110',
        },
        {
          cmd: 'show running-config interface gigabitethernet0/0',
          before: 'interface GigabitEthernet0/0\n ip address 10.1.1.1 255.255.255.0\n ip access-group 110 in\nend',
        },
      ],
      pc1: [
        { cmd: 'ipconfig', before: pcIp('10.1.1.10', '255.255.255.0', '10.1.1.1') },
        { cmd: 'curl http://10.2.2.10', before: '<html>Portal moved to https://10.2.2.10</html>' },
      ],
    },
    fix: {
      device: 'r1',
      context: ['ip access-list extended 110'],
      steps: [['15 permit tcp 10.1.1.0 0.0.0.255 host 10.2.2.10 eq 443', '15 permit tcp any host 10.2.2.10 eq 443']],
      logs: [],
      traps: [
        {
          match: ['permit tcp 10.1.1.0 0.0.0.255 host 10.2.2.10 eq 443', 'permit tcp any host 10.2.2.10 eq 443'],
          out: '% Without a sequence number this lands at the END, as line 30, after "deny ip any any". It would never match. Not applied. Give it a number between 10 and 20, like 15.',
        },
        {
          match: ['no 20'],
          out: '% That removes the deny, but an ACL still ends with an invisible "deny any". Port 443 would stay blocked. Not applied. Add a permit for 443 instead.',
        },
      ],
    },
    hints: [
      'HTTP works, HTTPS does not, same server. Something filters by port. Check the ACL on R1.',
      'show access-lists: line 10 permits www (80), line 20 denies the rest. Nothing permits 443. A new line must go BEFORE line 20.',
      'On R1: configure terminal, ip access-list extended 110, 15 permit tcp 10.1.1.0 0.0.0.255 host 10.2.2.10 eq 443.',
    ],
    debrief: 'ACLs are read top down, first match wins, and there is always an implicit deny at the end. Named-ACL mode with sequence numbers lets you slot a line in between existing ones without rewriting the list.',
  },
  {
    id: 'lab-lockout',
    title: 'Lockout',
    requires: 'c9-portsec',
    district: 'citadel',
    briefing: [
      { speaker: 'mara', text: 'Someone plugged a hub into the guard desk port last night. Port security did its job. I removed the hub, but the desk is still offline.' },
      { speaker: 'byte', text: 'A port that shut itself down does not wake up on its own. Not by default.' },
    ],
    symptom: 'The guard desk PC5 on SW1 Fa0/5 has no link, even after the rogue hub was removed.',
    devices: [
      { id: 'pc5', name: 'PC5', kind: 'pc', x: 10, y: 28, ip: '10.3.3.15' },
      { id: 'sw1', name: 'SW1', kind: 'switch', x: 45, y: 28 },
      { id: 'srv', name: 'GATE', kind: 'server', x: 88, y: 28, ip: '10.3.3.100' },
    ],
    links: [
      { a: 'pc5', b: 'sw1', lb: 'f0/5' },
      { a: 'sw1', b: 'srv', la: 'g0/1' },
    ],
    trip: ['pc5', 'sw1', 'srv', 'sw1', 'pc5'],
    breakAt: 0,
    pingCmd: 'C:\\> ping 10.3.3.100',
    failText: 'PING: transmit failed. General failure.\n(The network cable is unplugged.)',
    consoles: {
      sw1: [
        {
          cmd: 'show interfaces status',
          before:
            'Port      Name       Status       Vlan  Duplex  Speed Type\nFa0/4                notconnect   30    auto    auto  10/100BaseTX\nFa0/5     GUARD-DESK err-disabled 30    auto    auto  10/100BaseTX\nGi0/1     GATE       connected    30    a-full  a-1000 10/100/1000BaseTX',
          after:
            'Port      Name       Status       Vlan  Duplex  Speed Type\nFa0/4                notconnect   30    auto    auto  10/100BaseTX\nFa0/5     GUARD-DESK connected    30    a-full  a-100 10/100BaseTX\nGi0/1     GATE       connected    30    a-full  a-1000 10/100/1000BaseTX',
        },
        {
          cmd: 'show port-security interface fastethernet0/5',
          before:
            'Port Security              : Enabled\nPort Status                : Secure-shutdown\nViolation Mode             : Shutdown\nMaximum MAC Addresses      : 1\nTotal MAC Addresses        : 1\nSticky MAC Addresses       : 1\nLast Source Address:Vlan   : 0011.2233.4455:30\nSecurity Violation Count   : 1',
          after:
            'Port Security              : Enabled\nPort Status                : Secure-up\nViolation Mode             : Shutdown\nMaximum MAC Addresses      : 1\nTotal MAC Addresses        : 1\nSticky MAC Addresses       : 1\nLast Source Address:Vlan   : 0050.7966.6815:30\nSecurity Violation Count   : 0',
        },
        {
          cmd: 'show logging',
          before:
            '%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address 0011.2233.4455 on port FastEthernet0/5.\n%PM-4-ERR_DISABLE: psecure-violation error detected on Fa0/5, putting Fa0/5 in err-disable state\n%LINK-3-UPDOWN: Interface FastEthernet0/5, changed state to down',
        },
      ],
      pc5: [{ cmd: 'ipconfig', before: 'Ethernet adapter Ethernet:\n\n   Media State . . . . . . . . . . . : Media disconnected', after: pcIp('10.3.3.15', '255.255.255.0', '10.3.3.1') }],
    },
    fix: {
      device: 'sw1',
      context: ['interface f0/5'],
      steps: [['shutdown'], ['no shutdown']],
      stepLogs: [['%LINK-5-CHANGED: Interface FastEthernet0/5, changed state to administratively down']],
      logs: SHUT_LOGS('FastEthernet0/5'),
    },
    hints: [
      'Look at the port state on SW1. Is it just down, or something worse?',
      'err-disabled ports stay down until an admin bounces them (or errdisable recovery is set up).',
      'On SW1: configure terminal, interface f0/5, shutdown, then no shutdown.',
    ],
    debrief: 'Port security in shutdown mode err-disables the port on a violation. Remove the cause first, then shutdown / no shutdown. errdisable recovery cause psecure-violation can do it automatically after a timer.',
  },
]
