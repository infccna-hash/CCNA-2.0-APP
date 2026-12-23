import type { Lesson } from '../game/types'

// Two short Undercity missions for the very first topics of the course:
// what each network device does (blueprint 1.1) and how copper and fiber links are wired (1.2, 1.3).
// Written for Neon Grid; the facts follow the CCNA 200-301 v2.0 blueprint.

export const devicesLesson: Lesson = {
  id: 'u0-devices',
  title: 'Street Hardware',
  icon: '▣',
  briefing: 'Before you fight NULL, know your gear. Every box blinking in the Undercity has one job. Learn which.',
  teach: {
    title: 'Network devices',
    body: [
      'A network connects nodes so they can share resources. Clients and servers are the end hosts (endpoints).',
      'A client uses a service. A server provides it. One machine can be both at once.',
      'A switch connects hosts inside one LAN and has many ports for them. A router moves traffic between networks, like your LAN and the internet, and has fewer ports.',
      'A firewall allows or blocks traffic based on rules. A next-generation firewall (NGFW) adds deeper checks like application awareness and intrusion prevention. A host-based firewall is software on the PC itself.',
      'Cisco names to know: Catalyst = switch, ISR = router, ASA and Firepower = firewalls.',
    ],
    example: 'PC (client) -> switch (LAN) -> router (to other networks) -> firewall -> internet',
  },
  challenges: [
    {
      type: 'match',
      prompt: 'Match each device to its job.',
      pairs: [
        ['Switch', 'Connects hosts inside one LAN'],
        ['Router', 'Moves traffic between networks'],
        ['Firewall', 'Allows or blocks traffic by rules'],
        ['Server', 'Provides a service to clients'],
      ],
      explain: 'Switch = inside the LAN. Router = between networks. Firewall = rules. Server = gives the service, client = uses it.',
    },
    {
      type: 'mcq',
      prompt: 'Your laptop shares a folder with a coworker while it browses the web. What is it?',
      options: ['Both a client and a server', 'Only a client', 'Only a server', 'A router'],
      answer: 0,
      explain: 'Client and server are roles, not boxes. The laptop serves the folder and is a client of the web server at the same time.',
    },
    {
      type: 'match',
      prompt: 'NULL scrambled the Cisco labels. Put them back.',
      pairs: [
        ['Catalyst', 'Switch'],
        ['ISR', 'Router'],
        ['Firepower', 'Firewall'],
      ],
      explain: 'Catalyst switches, ISR routers (Integrated Services Router), and ASA or Firepower firewalls.',
    },
    {
      type: 'mcq',
      prompt: 'Which device usually has the most ports for end hosts?',
      options: ['Switch', 'Router', 'Firewall', 'Server'],
      answer: 0,
      explain: 'Switches are built to plug many hosts in. Routers have fewer interfaces because they join networks, not hosts.',
    },
    {
      type: 'fill',
      prompt: 'Complete the intel.',
      before: 'Firewall software running on the PC itself is a',
      after: 'firewall.',
      options: ['host-based', 'next-generation', 'stateless', 'perimeter'],
      answer: 0,
      explain: 'A host-based firewall filters what enters and leaves that one machine. A network firewall protects a whole segment.',
    },
    {
      type: 'mcq',
      prompt: 'What makes a firewall "next-generation"?',
      options: [
        'It adds deeper inspection, like knowing the application and stopping intrusions',
        'It only runs on IPv6',
        'It is a switch with more ports',
        'It filters by MAC address only',
      ],
      answer: 0,
      explain: 'An NGFW does what a classic firewall does plus application awareness, intrusion prevention (IPS) and more.',
    },
    {
      type: 'fill',
      prompt: 'Name the network.',
      before: 'Hosts in one building, joined by switches, form a',
      after: '(Local Area Network).',
      options: ['LAN', 'WAN', 'VPN', 'SAN'],
      answer: 0,
      explain: 'A LAN is a local network. Routers connect LANs to each other and to the WAN and internet.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'You can tell a switch from a router now. NULL is shaking. Slightly.' },
    { speaker: 'mara', text: 'Good. Now look at how those devices talk. Layers, runner.' },
  ],
}

export const pinsLesson: Lesson = {
  id: 'u2-pins',
  title: 'Crossed Wires',
  icon: '⇄',
  briefing: 'NULL disabled Auto MDI-X across the Undercity. Now every cable has to be the right one, or the link stays dark.',
  teach: {
    title: 'Pins, pairs and fiber',
    body: [
      'An Ethernet UTP cable ends in an RJ45 connector with 8 pins. The pairs are twisted to cancel EMI (electromagnetic interference).',
      'Speeds count bits per second, not bytes. 1 byte = 8 bits. 1 Gbps = 1,000,000,000 bits per second.',
      '10BASE-T and 100BASE-T use 2 pairs: pins 1-2 and 3-6. 1000BASE-T and 10GBASE-T use all 4 pairs and send on every pair at once.',
      'PCs, servers, routers and firewalls send on pins 1-2 and receive on 3-6. Switches do the opposite: send on 3-6, receive on 1-2.',
      'Without Auto MDI-X: different kinds (PC to switch, router to switch) need straight-through. Same kind (switch to switch, router to router, PC to PC) needs crossover, so send meets receive.',
      'Fiber plugs into an SFP transceiver. Multimode has a wider core and is cheaper, for shorter runs. Single-mode goes much farther.',
    ],
    example: 'Straight-through: 1-1, 2-2, 3-3, 6-6.   Crossover: 1-3, 2-6, 3-1, 6-2.',
  },
  challenges: [
    {
      type: 'mcq',
      prompt: 'Auto MDI-X is off. Which cable joins a router to a switch?',
      options: ['Straight-through', 'Crossover', 'Rollover', 'Coaxial'],
      answer: 0,
      explain: 'The router sends on 1-2 and the switch receives on 1-2, so the wires go straight through.',
    },
    {
      type: 'mcq',
      prompt: 'Auto MDI-X is off. Which cable joins two switches?',
      options: ['Crossover', 'Straight-through', 'Rollover', 'Single-mode fiber'],
      answer: 0,
      explain: 'Both switches send on 3-6. A crossover turns one side\u2019s send pins into the other side\u2019s receive pins.',
    },
    {
      type: 'match',
      prompt: 'Which pins does each device send on (10/100 Mbps)?',
      pairs: [
        ['PC', 'Sends on 1-2'],
        ['Switch', 'Sends on 3-6'],
      ],
      explain: 'PCs, servers, routers and firewalls send on 1-2. Switches send on 3-6. That difference is why PC to switch is straight-through.',
    },
    {
      type: 'match',
      prompt: 'How many wire pairs does each standard use?',
      pairs: [
        ['100BASE-T', '2 pairs (4 wires)'],
        ['1000BASE-T', '4 pairs (8 wires)'],
      ],
      explain: '10 and 100 Mbps use pins 1-2 and 3-6 only. Gigabit and 10 Gig use all four pairs: 1-2, 3-6, 4-5, 7-8.',
    },
    {
      type: 'mcq',
      prompt: 'Why are the wires in a UTP cable twisted in pairs?',
      options: ['To cancel electromagnetic interference (EMI)', 'To make the cable longer', 'To carry power', 'To encrypt the signal'],
      answer: 0,
      explain: 'Twisting makes outside noise hit both wires of a pair equally, so it cancels out. Fiber avoids EMI completely.',
    },
    {
      type: 'fill',
      prompt: 'Both ends talk at once. Name the mode.',
      before: 'Sending and receiving at the same time is',
      after: 'duplex.',
      options: ['full', 'half', 'auto', 'single'],
      answer: 0,
      explain: 'Full duplex sends and receives at the same time. Half duplex takes turns.',
    },
    {
      type: 'match',
      prompt: 'Match each fiber standard to its maximum length.',
      pairs: [
        ['10GBASE-SR', '400 m (multimode)'],
        ['10GBASE-LR', '10 km (single-mode)'],
        ['10GBASE-ER', '30 km (single-mode)'],
      ],
      explain:
        'SR = short reach, LR = long reach, ER = extended reach. All three come from 802.3ae. 1000BASE-LX (802.3z) does 550 m on multimode or 5 km on single-mode.',
    },
    {
      type: 'mcq',
      prompt: 'Two buildings are 300 m apart. You want the cheapest cable that works. Which?',
      options: ['Multimode fiber', 'Single-mode fiber', 'Cat6 UTP', 'Crossover UTP'],
      answer: 0,
      explain: 'Copper stops at 100 m. Multimode fiber covers a few hundred meters and costs less than single-mode.',
    },
    {
      type: 'mcq',
      prompt: 'What does a fiber cable plug into on a switch?',
      options: ['An SFP transceiver', 'An RJ45 port', 'The console port', 'A PoE injector'],
      answer: 0,
      explain: 'SFP (Small Form-factor Pluggable) modules turn the switch port into a fiber port.',
    },
    {
      type: 'mcq',
      prompt: 'Why is UTP a security risk that fiber is not?',
      options: [
        'Copper leaks a faint signal that can be picked up and copied',
        'UTP is always unencrypted and fiber is always encrypted',
        'UTP cables have no shielding against water',
        'Fiber cannot be cut',
      ],
      answer: 0,
      explain: 'Electric signals in copper radiate a little. Light in fiber stays inside the glass, and fiber is immune to EMI too.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'Send meets receive. Every link green. Try Cable Run on the map for more reps.' },
    { speaker: 'mara', text: 'Every link is up. Now learn to talk to the routers on the other end.' },
  ],
}
