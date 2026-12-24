import type { DesignMission } from '../game/design'
import type { Cfg } from '../game/incident'
import { localize, mapDesign } from '../i18n/content'

// Design missions: what the client needs, never how to build it. tests/designs.test.ts holds one design per
// mission that passes for exactly the par cost, and the classic wrong designs with the check that catches each.

const G = 'gigabitethernet'

/** Two providers and the web server behind them. Each routes the client's block, and backs up the other. */
const internet = (block: string, mask: string): Pick<DesignMission, 'links' | 'setup'> & { devices: DesignMission['devices'] } => ({
  devices: [
    { name: 'ISP1', kind: 'router', x: 38, y: 8, locked: true },
    { name: 'ISP2', kind: 'router', x: 72, y: 8, locked: true },
    { name: 'WEB', kind: 'pc', x: 11, y: 8, locked: true },
  ],
  links: [
    [`ISP1 ${G}0/1`, `ISP2 ${G}0/1`],
    [`ISP1 ${G}0/2`, 'WEB fastethernet0'],
  ],
  setup: [
    [
      'ISP1',
      ...['interface g0/0', 'ip address 198.51.100.1 255.255.255.252', 'no shutdown'],
      ...['interface g0/1', 'ip address 100.64.0.1 255.255.255.252', 'no shutdown'],
      ...['interface g0/2', 'ip address 192.0.2.1 255.255.255.0', 'no shutdown'],
      `ip route ${block} ${mask} 198.51.100.2`,
      `ip route ${block} ${mask} 100.64.0.2 10`,
    ],
    [
      'ISP2',
      ...['interface g0/0', 'ip address 203.0.113.1 255.255.255.252', 'no shutdown'],
      ...['interface g0/1', 'ip address 100.64.0.2 255.255.255.252', 'no shutdown'],
      'ip route 192.0.2.0 255.255.255.0 100.64.0.1',
      `ip route ${block} ${mask} 203.0.113.2`,
      `ip route ${block} ${mask} 100.64.0.1 10`,
    ],
    ['WEB', 'ip 192.0.2.80/24 192.0.2.1'],
  ] as Cfg[],
})

const edge = internet('10.70.0.0', '255.255.255.0')
const core = internet('10.80.0.0', '255.255.254.0')

const designsEn: DesignMission[] = [
  {
    id: 'des-clinic',
    title: 'Street Clinic',
    requires: 'm4-intervlan',
    district: 'market',
    brief:
      'A back-alley clinic opens on Monday. The owner has one small block of addresses, little money, and big plans. Everything you build now has to last two years.',
    needs: [
      'Staff, cameras and guests are three groups. A broadcast in one must never reach another.',
      'All three groups can reach each other through a router.',
      'Each group gets more devices later, so there must be a free switch port beside every PC.',
      'One building, one router is fine. If it dies, the clinic closes for an hour.',
    ],
    block: '192.168.50.0/24',
    budget: 1500,
    par: 1140,
    xp: 40,
    devices: [
      { name: 'STAFF1', kind: 'pc', x: 20, y: 56 },
      { name: 'CAM1', kind: 'pc', x: 50, y: 56 },
      { name: 'GUEST1', kind: 'pc', x: 80, y: 56 },
    ],
    links: [],
    setup: [],
    segments: [
      { name: 'STAFF', now: 40, hosts: 100, members: ['STAFF1'] },
      { name: 'CAMERAS', now: 20, hosts: 50, members: ['CAM1'] },
      { name: 'GUESTS', now: 10, hosts: 25, members: ['GUEST1'] },
    ],
    flows: [
      ['STAFF1', 'CAM1'],
      ['STAFF1', 'GUEST1'],
      ['CAM1', 'GUEST1'],
    ],
    survive: {},
    hints: [
      'Four equal quarters of a /24 hold 62 devices each. Is that enough for the biggest group? Subnets do not have to be the same size.',
      'Place the biggest group first, then the next, then the smallest. Each one starts where the last one ended.',
      'One switch can hold three broadcast domains, and one router port can serve all three over a trunk.',
    ],
    review: [
      'You sized for the plan, not for today. Renumbering a live network costs far more than a few spare addresses.',
      'Big subnets first keeps the block tidy: each one starts on its own boundary and the free space stays in one piece.',
      'One trunk to the router carries all three groups. That saves ports, but they share its bandwidth. A busy site would use a Layer 3 switch instead.',
      'On real gear, guests would also get an access list. Separate VLANs stop broadcasts, but the router still forwards everything between them.',
    ],
  },
  {
    id: 'des-tower',
    title: 'Three Floors Up',
    requires: 'm8-stp',
    district: 'market',
    brief:
      'A trading house rents three floors. Last year a cleaner unplugged one cable between floors and trading stopped for a day. The owner wants that to be impossible.',
    needs: [
      'SALES1 and OPS1 sit on floor 1, SALES2 on floor 2, OPS2 on floor 3. Each floor has its own switch.',
      'Sales is one subnet and Ops is another, on every floor they use.',
      'Any single cable between two switches can be pulled and nobody notices.',
      'OPS1 can reach the management address of every switch.',
      'The router is not covered: there is a spare on the shelf.',
    ],
    block: '172.20.8.0/22',
    budget: 2000,
    par: 1780,
    xp: 50,
    devices: [
      { name: 'SALES1', kind: 'pc', x: 12, y: 58 },
      { name: 'OPS1', kind: 'pc', x: 34, y: 58 },
      { name: 'SALES2', kind: 'pc', x: 60, y: 58 },
      { name: 'OPS2', kind: 'pc', x: 86, y: 58 },
    ],
    links: [],
    setup: [],
    segments: [
      { name: 'SALES', now: 180, hosts: 300, members: ['SALES1', 'SALES2'] },
      { name: 'OPS', now: 60, hosts: 100, members: ['OPS1', 'OPS2'] },
    ],
    flows: [
      ['SALES1', 'SALES2'],
      ['OPS1', 'OPS2'],
      ['SALES1', 'OPS2'],
      ['OPS1', 'SALES2'],
    ],
    places: {
      kind: 'floor',
      groups: [['SALES1', 'OPS1'], ['SALES2'], ['OPS2']],
    },
    manageFrom: 'OPS1',
    survive: { cut: 'switch' },
    hints: [
      'Count the paths between each pair of switches. With three switches in a row, every cable is the only way across.',
      'When a cable is cut, traffic crosses a switch where that VLAN has no users. That switch still needs the VLAN, and so do its trunks.',
      'A switch answers from its SVI. To answer someone in another subnet it needs a default gateway, just like a PC.',
    ],
    review: [
      'A ring is the cheapest way to survive one cut: one more cable than a chain. It does not survive two.',
      'The ring only works because spanning tree blocks one port and opens it again when a cable dies. This game does that for you. On real switches, choose the root bridge yourself.',
      'A VLAN must exist on every switch it might cross after a failure, not only where its users sit. That mistake stays hidden until the day of the cut.',
      'Bigger companies hang every floor from two core switches instead. It costs more, and then a whole switch can die too.',
    ],
  },
  {
    id: 'des-depots',
    title: 'Three Towns',
    requires: 'h4-floating',
    district: 'highway',
    brief:
      'A freight company has a head office and two depots, each in its own town. Leased lines are expensive, but a depot that cannot reach the office stops shipping.',
    needs: [
      'The office, the dock and the mine are in three towns. Only leased lines between routers join them.',
      'Every site can reach the other two.',
      'Any single leased line can fail and every site still reaches the others.',
      'Each site is one subnet. The links between routers use the same block.',
    ],
    block: '10.60.0.0/22',
    budget: 4200,
    par: 3960,
    xp: 60,
    devices: [
      { name: 'OFFICE1', kind: 'pc', x: 50, y: 58 },
      { name: 'DOCK1', kind: 'pc', x: 14, y: 58 },
      { name: 'MINE1', kind: 'pc', x: 86, y: 58 },
    ],
    links: [],
    setup: [],
    segments: [
      { name: 'OFFICE', now: 200, hosts: 400, members: ['OFFICE1'] },
      { name: 'DOCK', now: 60, hosts: 100, members: ['DOCK1'] },
      { name: 'MINE', now: 60, hosts: 100, members: ['MINE1'] },
    ],
    flows: [
      ['OFFICE1', 'DOCK1'],
      ['OFFICE1', 'MINE1'],
      ['DOCK1', 'MINE1'],
    ],
    places: { kind: 'town', groups: [['OFFICE1'], ['DOCK1'], ['MINE1']] },
    survive: { cut: 'line' },
    hints: [
      'Two lines connect three towns. How many do you need so that losing any one still leaves them connected?',
      'A second path is only useful if the routers know about it. What tells them when the first one is gone?',
      'OSPF finds the way around by itself. With static routes, every route needs a backup with a higher distance, on every router.',
    ],
    review: [
      'With three sites, a triangle is both the ring and the full mesh. With ten sites a full mesh needs 45 lines, so real networks use two hubs or a provider’s VPN.',
      'OSPF and floating static routes both pass here. Count the lines you typed, then imagine a fourth town: that is why networks this shape run a routing protocol.',
      'A static route only disappears when its own interface goes down. If the line fails further away, the router keeps sending into the hole. OSPF notices, because the hellos stop.',
      'A /30 or a /31 on each line keeps the rest of the block free for people.',
    ],
  },
  {
    id: 'des-edge',
    title: 'Two Ways Out',
    requires: 'h4-floating',
    district: 'highway',
    brief:
      'A news studio streams all day. It pays for two providers: ISP1 at a flat rate, and ISP2 as an emergency line that bills by the gigabyte. The last admin used both by accident, and the bill was legendary.',
    needs: [
      'The office and the servers are two subnets that reach each other and WEB, on the internet.',
      'Internet traffic goes out through ISP1 as long as that line is up.',
      'If either provider’s line is cut, everyone still reaches WEB.',
      'ISP1 is 198.51.100.1 and expects you at 198.51.100.2/30. ISP2 is 203.0.113.1 and expects you at 203.0.113.2/30.',
      'Both providers route your whole block to those addresses. No NAT is needed.',
    ],
    block: '10.70.0.0/24',
    budget: 1800,
    par: 1530,
    xp: 50,
    devices: [
      ...edge.devices,
      { name: 'DESK1', kind: 'pc', x: 28, y: 58 },
      { name: 'SRV1', kind: 'pc', x: 72, y: 58 },
    ],
    links: edge.links,
    setup: edge.setup,
    segments: [
      { name: 'OFFICE', now: 60, hosts: 120, members: ['DESK1'] },
      { name: 'SERVERS', now: 12, hosts: 30, members: ['SRV1'] },
    ],
    flows: [
      ['DESK1', 'WEB'],
      ['SRV1', 'WEB'],
      ['DESK1', 'SRV1'],
    ],
    avoid: { from: 'DESK1', to: 'WEB', device: 'ISP2' },
    survive: { cut: 'line' },
    hints: [
      'You cannot list every network on the internet. Which single route covers them all?',
      'Two default routes with the same distance share the traffic, and ISP2 sends its bill. Make the emergency one less attractive.',
      'A /27 has 30 usable addresses, and your router takes one of them.',
    ],
    review: [
      'The floating default route is the classic small-company answer: it sits outside the table until the main one leaves.',
      'It has a blind spot. If ISP1 fails somewhere behind its own router, your line stays up and the route stays in. Real routers add IP SLA tracking, which pings something further away.',
      'One router still carries everything. The next step up is two routers sharing a gateway address with HSRP or VRRP.',
      'Leave room for the gateway when you size a subnet. Thirty servers do not fit in a /27.',
    ],
  },
  {
    id: 'des-core',
    title: 'The Core Exchange',
    requires: 'h6-ospf-config',
    district: 'highway',
    brief:
      'The city’s exchange is moving in: headquarters with a server room, an east branch and a west branch. NULL will test this one personally. Any line can go, and any router can go, and the rest of the city must not care.',
    needs: [
      'Headquarters (STAFF1 and SRV1), east and west are three towns, joined only by leased lines between routers.',
      'Staff and servers are separate subnets. Everyone reaches everyone, and WEB.',
      'Any single line can fail, provider lines included, and nobody loses a connection.',
      'If one router dies, only its own site goes dark. The others still reach each other and WEB.',
      'ISP1 (198.51.100.1/30) and ISP2 (203.0.113.1/30) each accept one line, with your end at .2. ISP1 is at headquarters, ISP2 at a branch of your choice.',
    ],
    block: '10.80.0.0/23',
    budget: 4700,
    par: 4370,
    xp: 90,
    devices: [
      ...core.devices,
      { name: 'EAST1', kind: 'pc', x: 88, y: 59 },
      { name: 'STAFF1', kind: 'pc', x: 38, y: 59 },
      { name: 'SRV1', kind: 'pc', x: 62, y: 59 },
      { name: 'WEST1', kind: 'pc', x: 12, y: 59 },
    ],
    links: core.links,
    setup: core.setup,
    segments: [
      { name: 'STAFF', now: 120, hosts: 200, members: ['STAFF1'] },
      { name: 'SERVERS', now: 15, hosts: 30, members: ['SRV1'] },
      { name: 'EAST', now: 30, hosts: 60, members: ['EAST1'] },
      { name: 'WEST', now: 30, hosts: 60, members: ['WEST1'] },
    ],
    flows: [
      ['STAFF1', 'SRV1'],
      ['STAFF1', 'EAST1'],
      ['STAFF1', 'WEST1'],
      ['SRV1', 'WEST1'],
      ['EAST1', 'WEST1'],
      ['STAFF1', 'WEB'],
      ['SRV1', 'WEB'],
      ['EAST1', 'WEB'],
      ['WEST1', 'WEB'],
    ],
    places: { kind: 'town', groups: [['STAFF1', 'SRV1'], ['EAST1'], ['WEST1']] },
    survive: { cut: 'line', kill: 'router' },
    hints: [
      'Write the four subnets down first, biggest to smallest. They fill most of the block, and the lines between routers need a few addresses too.',
      'Let OSPF handle the inside. The way out is a default route on every router, plus a backup one that points somewhere else.',
      'Draw both default routes of every router as arrows. Now remove one line at a time. Do any two routers end up pointing at each other?',
    ],
    review: [
      'You kept two problems apart: a routing protocol inside, default routes at the edge. Each one fails on its own terms, which makes trouble easier to find.',
      'Loops hide in backup routes. Each router’s backup looked right alone, and only the arrows drawn together show who sends to whom after a cut.',
      'On real routers the edge would announce its default route into OSPF (default-information originate), so the branches need no static routes at all.',
      'Every site still depends on one router and one switch. That was the client’s choice, and it belongs in writing before you leave.',
    ],
  },
]

export const designs = localize(designsEn, mapDesign)
