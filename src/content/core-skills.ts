import type { Lesson } from '../game/types'

// Five missions for core skills the rest of the game leans on: the IOS CLI, Ethernet switching and ARP,
// VLSM, DTP and VTP, and a packet's full trip across routers. Written for Neon Grid.

export const cliLesson: Lesson = {
  id: 'u2-cli',
  title: 'Jack In',
  icon: '›_',
  briefing: 'Every router in the city answers to the same command line. Learn its modes before NULL learns them for you.',
  teach: {
    title: 'The Cisco IOS command line',
    body: [
      'Reach the CLI through the console port (rollover cable plus a terminal app like PuTTY), or over the network with SSH (or Telnet, which is unencrypted).',
      'User EXEC (R1>) only lets you look. enable takes you to privileged EXEC (R1#). configure terminal opens global config (R1(config)#).',
      'end or Ctrl-Z jumps back to privileged EXEC. exit goes up one level. do runs an EXEC command from inside config mode. no undoes a command.',
      'running-config is live in RAM and lost on reload. startup-config is in NVRAM and loads at boot. Save with copy running-config startup-config (or write memory).',
      'enable secret protects privileged EXEC with a hash. enable password is weaker, and if both exist, the secret wins. service password-encryption hides the other plain-text passwords with a weak cipher.',
    ],
    example: 'R1> enable\nR1# configure terminal\nR1(config)# hostname EDGE\nEDGE(config)# end\nEDGE# copy running-config startup-config',
  },
  challenges: [
    {
      type: 'order',
      prompt: 'From first login to global configuration, in order.',
      items: ['User EXEC (R1>)', 'Privileged EXEC (R1#)', 'Global config (R1(config)#)'],
      explain: 'enable moves you from > to #. configure terminal moves you from # into (config)#.',
    },
    {
      type: 'terminal',
      prompt: 'You are at R1>. Get into privileged EXEC mode.',
      device: 'R1>',
      accept: ['enable', 'en', 'ena', 'enab', 'enabl'],
      explain: 'enable (short: en) takes you from user EXEC to privileged EXEC.',
    },
    {
      type: 'terminal',
      prompt: 'Save the live config so it survives a reload.',
      device: 'R1#',
      accept: [
        'copy running-config startup-config',
        'copy run start',
        'copy run startup-config',
        'copy running-config start',
        'wr',
        'write',
        'write memory',
        'wr mem',
        'write mem',
      ],
      explain: 'copy running-config startup-config (or write memory) copies RAM to NVRAM.',
    },
    {
      type: 'match',
      prompt: 'Where does each config live?',
      pairs: [
        ['running-config', 'RAM, lost on reload'],
        ['startup-config', 'NVRAM, loaded at boot'],
      ],
      explain: 'Changes go into the running-config at once. Only a save puts them in the startup-config.',
    },
    {
      type: 'mcq',
      prompt: 'A router has both enable password and enable secret set. Which one does it ask for?',
      options: ['enable secret', 'enable password', 'Either one works', 'Neither until you reload'],
      answer: 0,
      explain: 'enable secret always wins. It is stored as a hash, so use it instead of enable password.',
    },
    {
      type: 'mcq',
      prompt: 'You are in R1(config)# and want to see the interfaces without leaving. What do you type?',
      options: ['do show ip interface brief', 'show ip interface brief', 'exit show ip interface brief', 'run show ip interface brief'],
      answer: 0,
      explain: 'do runs an EXEC command from any config mode. Without it, config mode rejects show.',
    },
    {
      type: 'fill',
      prompt: 'Hide the plain-text passwords in the config.',
      before: 'R1(config)#',
      after: '',
      options: ['service password-encryption', 'enable secret', 'crypto key generate rsa', 'no password'],
      answer: 0,
      explain: 'service password-encryption scrambles plain-text passwords with a weak cipher (type 7). It stops shoulder surfing, not attackers.',
    },
    {
      type: 'mcq',
      prompt: 'Which cable and app reach a brand-new router that has no IP address yet?',
      options: [
        'A console (rollover) cable and a terminal app',
        'A crossover cable and a web browser',
        'Wi-Fi and SSH',
        'A straight-through cable and Telnet',
      ],
      answer: 0,
      explain: 'SSH and Telnet need an IP address. The console port works out of the box.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'You speak IOS now. Mostly in abbreviations, like a real engineer.' },
    { speaker: 'mara', text: 'Then let\u2019s give those routers addresses.' },
  ],
}

export const switchingLesson: Lesson = {
  id: 'm0-switching',
  title: 'Frame Hunters',
  icon: '⧉',
  briefing: 'The Market runs on switches. Before you split it into VLANs, watch how one switch learns who lives where.',
  teach: {
    title: 'Ethernet switching and ARP',
    body: [
      'An Ethernet frame carries a destination MAC, a source MAC and a Type field (the EtherType, like IPv4), then the packet, then the FCS, a CRC the receiver uses to spot errors.',
      'A MAC address is 48 bits, 12 hex digits. The first half (the OUI) names the manufacturer.',
      'A switch learns from the SOURCE MAC of every frame: it notes which port that address lives on. Entries age out after 5 minutes of silence.',
      'It forwards by DESTINATION MAC. Known unicast: out one port. Broadcast (ffff.ffff.ffff) or unknown unicast: flooded out every port except the one it came in on.',
      'ARP finds the MAC for an IP in the same LAN: a broadcast request ("who has 10.0.0.1?"), then a unicast reply. Both sides cache the result.',
    ],
    example: 'SW1# show mac address-table\nPC# arp -a',
  },
  challenges: [
    {
      type: 'mcq',
      prompt: 'A switch receives a frame. Which address does it use to LEARN?',
      options: ['The source MAC', 'The destination MAC', 'The source IP', 'The destination IP'],
      answer: 0,
      explain: 'Learning uses the source MAC and the port it arrived on. Forwarding uses the destination MAC.',
    },
    {
      type: 'mcq',
      prompt: 'The destination MAC is not in the table yet. What does the switch do?',
      options: ['Floods it out every port except the incoming one', 'Drops it', 'Sends it back to the sender', 'Asks the router'],
      answer: 0,
      explain: 'Unknown unicast is flooded, just like a broadcast. When the reply comes back, the switch learns that MAC too.',
    },
    {
      type: 'match',
      prompt: 'Match each frame field to its job.',
      pairs: [
        ['Destination MAC', 'Who the frame is for'],
        ['Type', 'What is inside (IPv4, IPv6)'],
        ['FCS', 'Error check (CRC)'],
      ],
      explain: 'Destination and source come first, then Type, then the payload, and the FCS trails the frame.',
    },
    {
      type: 'order',
      prompt: 'PC1 pings 10.0.0.2 on its own LAN for the first time. Put the steps in order.',
      items: ['PC1 broadcasts an ARP request', 'PC2 unicasts an ARP reply', 'PC1 sends the ICMP echo request', 'PC2 answers with an echo reply'],
      explain: 'No MAC yet, so ARP goes first. Once PC1 knows PC2\u2019s MAC, the ping frames are unicast.',
    },
    {
      type: 'fill',
      prompt: 'Complete the intel.',
      before: 'The first 24 bits of a MAC address are the',
      after: ', which names the manufacturer.',
      options: ['OUI', 'FCS', 'EtherType', 'VLAN ID'],
      answer: 0,
      explain: 'OUI = Organizationally Unique Identifier, assigned by the IEEE. The vendor numbers the other half.',
    },
    {
      type: 'terminal',
      prompt: 'Show which MAC addresses the switch has learned, and on which ports.',
      device: 'SW1#',
      accept: ['show mac address-table', 'sh mac address-table', 'show mac addr', 'sh mac add', 'sh mac address', 'show mac address', 'sh mac addr'],
      explain: 'show mac address-table lists each VLAN, MAC, type (dynamic or static) and port.',
    },
    {
      type: 'mcq',
      prompt: 'What is the destination MAC of an ARP request?',
      options: ['ffff.ffff.ffff (broadcast)', 'The target\u2019s MAC', 'The default gateway\u2019s MAC', '0000.0000.0000'],
      answer: 0,
      explain: 'The sender doesn\u2019t know the MAC yet, so it asks everyone. The reply comes back unicast.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'Learn from the source, forward by the destination. Even I can remember that.' },
    { speaker: 'mara', text: 'Now carve that flat LAN into VLANs.' },
  ],
}

export const vlsmLesson: Lesson = {
  id: 'u4-vlsm',
  title: 'Odd Lots',
  icon: '▤',
  briefing: 'Not every block needs the same size. The rebels need one big LAN, two small ones and a wire between routers. Cut the space to fit.',
  teach: {
    title: 'VLSM',
    body: [
      'FLSM cuts a block into equal subnets. VLSM (variable length) gives each subnet only the size it needs.',
      'Each borrowed bit doubles the subnets and halves their size. A subnet with h host bits holds 2^h - 2 hosts.',
      'Method: sort the needs from largest to smallest. Give the largest subnet the start of the block, the next one starts right after its broadcast, and so on.',
      'Router-to-router links need 2 addresses: /30 (4 addresses, 2 usable) or /31 (just the 2 addresses, no network or broadcast).',
    ],
    example: '192.168.1.0/24 for 100, 50, 20 hosts and one router link:\n.0/25 (126)  .128/26 (62)  .192/27 (30)  .224/30 (2)',
  },
  challenges: [
    {
      type: 'sprint',
      prompt: 'Smallest prefix length for a subnet of 100 hosts? (type a number, like 25)',
      accept: ['25', '/25'],
      seconds: 25,
      explain: '7 host bits give 126 hosts. 6 would give only 62. 32 - 7 = /25.',
    },
    {
      type: 'sprint',
      prompt: 'Smallest prefix length for 50 hosts?',
      accept: ['26', '/26'],
      seconds: 25,
      explain: '6 host bits give 62 hosts. 32 - 6 = /26.',
    },
    {
      type: 'sprint',
      prompt: 'Smallest prefix length for 20 hosts?',
      accept: ['27', '/27'],
      seconds: 25,
      explain: '5 host bits give 30. 4 bits give only 14. 32 - 5 = /27.',
    },
    {
      type: 'order',
      prompt: 'VLSM rule: assign these from the start of the block first.',
      items: ['LAN A, 100 hosts', 'LAN B, 50 hosts', 'LAN C, 20 hosts', 'Router link, 2 hosts'],
      explain: 'Largest first keeps every subnet on a boundary that fits its size, with no gaps.',
    },
    {
      type: 'match',
      prompt: 'Carve 192.168.1.0/24 largest first. Match each need to its subnet.',
      pairs: [
        ['100 hosts', '192.168.1.0/25'],
        ['50 hosts', '192.168.1.128/26'],
        ['20 hosts', '192.168.1.192/27'],
        ['Router link', '192.168.1.224/30'],
      ],
      explain: 'Each subnet starts right after the previous broadcast: .127, then .191, then .223.',
    },
    {
      type: 'mcq',
      prompt: 'Which mask fits a point-to-point link with no wasted addresses at all?',
      options: ['/31', '/30', '/29', '/32'],
      answer: 0,
      explain: 'A /31 has exactly 2 addresses, both usable on a point-to-point link. A /30 spends two more on network and broadcast.',
    },
    {
      type: 'sprint',
      prompt: '10.0.0.0/26 is used. What is the network address of the next subnet?',
      accept: ['10.0.0.64'],
      seconds: 30,
      explain: 'A /26 holds 64 addresses: .0 to .63. The next subnet starts at .64.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'Not one address wasted. Accounting would be proud. We don\u2019t have accounting.' },
    { speaker: 'mara', text: 'NULL is hiding in the new protocol space. IPv6. Follow it.' },
  ],
}

export const dtpLesson: Lesson = {
  id: 'm2-dtp',
  title: 'Quiet Deals',
  icon: '⇋',
  briefing: 'Market switches are cutting trunk deals with anyone who asks, and sharing VLAN lists behind your back. Shut down DTP and tame VTP.',
  teach: {
    title: 'DTP and VTP',
    body: [
      'DTP lets Cisco switch ports negotiate trunking. dynamic desirable actively asks to trunk. dynamic auto only agrees if the other side asks.',
      'auto + auto = access. desirable + auto, desirable + desirable, or either with trunk = trunk. An attacker can use DTP to get a trunk, so set the mode by hand and add switchport nonegotiate.',
      'VTP copies the VLAN database between switches in the same VTP domain. The highest revision number wins, so a switch added with a higher revision can wipe everyone\u2019s VLANs.',
      'VTP modes: server (creates VLANs, syncs), client (syncs, can\u2019t edit), transparent (keeps its own VLANs, passes VTP on, revision stays 0), off.',
    ],
    example: 'SW1(config-if)# switchport mode trunk\nSW1(config-if)# switchport nonegotiate\nSW1# show interfaces fa0/1 switchport',
  },
  challenges: [
    {
      type: 'match',
      prompt: 'Both ends use DTP. What does each pair become?',
      pairs: [
        ['auto + auto', 'Access'],
        ['auto + desirable', 'Trunk'],
        ['desirable + desirable', 'Trunk (both ask)'],
      ],
      explain: 'Someone has to ask. auto never asks, so auto + auto stays an access port.',
    },
    {
      type: 'fill',
      prompt: 'Trunk set by hand. Now stop the port from sending DTP at all.',
      before: 'SW1(config-if)# switchport',
      after: '',
      options: ['nonegotiate', 'mode dynamic auto', 'trunk encapsulation dot1q', 'access vlan 1'],
      answer: 0,
      explain: 'switchport nonegotiate turns DTP off. Use it with a manual mode (access or trunk).',
    },
    {
      type: 'mcq',
      prompt: 'Why is DTP a security risk?',
      options: [
        'An attacker\u2019s device can negotiate a trunk and reach every VLAN',
        'It sends passwords in plain text',
        'It disables STP',
        'It changes the native VLAN to 999',
      ],
      answer: 0,
      explain: 'This is switch spoofing. Ports left in dynamic modes will trunk with anything that asks.',
    },
    {
      type: 'mcq',
      prompt: 'A lab switch with VTP revision 50 joins the domain, whose revision is 12. What happens?',
      options: [
        'Every switch copies the lab switch\u2019s VLAN list',
        'The lab switch copies the domain',
        'Nothing, revisions only go down',
        'VTP shuts down',
      ],
      answer: 0,
      explain:
        'The highest revision wins. If the lab switch\u2019s VLANs differ, they replace everyone\u2019s. Reset its revision first (change the domain or go transparent).',
    },
    {
      type: 'match',
      prompt: 'Match each VTP mode to what it does.',
      pairs: [
        ['Server', 'Creates VLANs and advertises them'],
        ['Client', 'Syncs, but cannot edit VLANs'],
        ['Transparent', 'Keeps its own VLANs, passes VTP along'],
      ],
      explain: 'Transparent switches keep revision 0 and never sync, but they forward VTP messages to the others.',
    },
    {
      type: 'terminal',
      prompt: 'Check the VTP domain, mode and revision on this switch.',
      device: 'SW1#',
      accept: ['show vtp status', 'sh vtp status', 'sh vtp stat', 'show vtp stat', 'sh vtp st'],
      explain: 'show vtp status shows the version, domain name, mode, revision number and VLAN count.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'No more back-room trunk deals. The Market hates paperwork, but it hates NULL more.' },
    { speaker: 'mara', text: 'Trunks locked down. Next, the stall owners: phones, access points, servers.' },
  ],
}

export const packetLesson: Lesson = {
  id: 'h0-packet',
  title: 'Courier Run',
  icon: '➜',
  briefing:
    'A message has to cross two routers to reach the rebel safehouse. Ride along and watch every address that changes, and every one that doesn\u2019t.',
  teach: {
    title: 'The life of a packet',
    body: [
      'A host compares the destination with its own subnet. Same subnet: send straight to it. Different subnet: send to the default gateway.',
      'To reach the gateway it needs the gateway\u2019s MAC, so it ARPs for the gateway\u2019s IP, not for the far host.',
      'Each router strips the frame, looks up the destination IP (longest prefix wins), decrements the TTL, and builds a new frame for the next hop, using ARP if needed.',
      'Along the way the source and destination IP stay the same (without NAT). The MAC addresses change at every router hop.',
      'Switches never rewrite frames. They only forward or flood.',
    ],
    example: 'PC1 -> SW1 -> R1 -> R2 -> SW2 -> PC3\nIP: PC1 -> PC3 the whole way. MAC: new pair on every link between routers.',
  },
  challenges: [
    {
      type: 'mcq',
      prompt: 'PC1 (10.1.1.10/24) sends to 10.3.3.30. Whose MAC does PC1 ARP for?',
      options: ['Its default gateway', '10.3.3.30', 'The switch', 'Nobody, it broadcasts the packet'],
      answer: 0,
      explain: 'The destination is in another subnet, so the frame goes to the gateway. PC1 never needs the far host\u2019s MAC.',
    },
    {
      type: 'mcq',
      prompt: 'PC1 sends a packet to PC3 across routers R1 and R2. As it leaves R1 toward R2, what is the same as when PC1 sent it?',
      options: ['The source and destination IP addresses', 'The source MAC', 'The destination MAC', 'The TTL'],
      answer: 0,
      explain: 'Routers rewrite the frame (both MACs) and lower the TTL. The IP addresses only change with NAT.',
    },
    {
      type: 'order',
      prompt: 'A router receives a frame for its own MAC. Order what it does.',
      items: [
        'Removes the Ethernet header',
        'Looks up the destination IP in the routing table',
        'Decrements the TTL',
        'Puts the packet in a new frame for the next hop',
      ],
      explain: 'De-encapsulate, route (longest prefix), lower TTL (drop at 0), re-encapsulate with the next hop\u2019s MAC.',
    },
    {
      type: 'mcq',
      prompt: 'What does a switch change in a frame it forwards?',
      options: ['Nothing', 'The source MAC', 'The destination MAC', 'The TTL'],
      answer: 0,
      explain: 'Switches are transparent. They read MACs to decide where to send the frame and leave the frame as it is.',
    },
    {
      type: 'match',
      prompt: 'PC1 sends a packet to PC3 across routers R1 and R2. On the link between R1 and R2, fill in the frame\u2019s addresses.',
      pairs: [
        ['Source MAC', 'R1\u2019s outgoing interface'],
        ['Destination MAC', 'R2\u2019s incoming interface'],
        ['Destination IP', 'PC3'],
      ],
      explain: 'Each link has its own MAC pair. The IP header still says PC1 to PC3.',
    },
    {
      type: 'mcq',
      prompt: 'A packet arrives at a router with TTL 1. What happens?',
      options: [
        'It is dropped and an ICMP Time Exceeded goes back to the sender',
        'It is forwarded with TTL 0',
        'The router resets TTL to 255',
        'It is flooded',
      ],
      answer: 0,
      explain: 'TTL would hit 0, so the router drops it and tells the sender. Traceroute uses exactly this.',
    },
    {
      type: 'mcq',
      prompt: 'PC1 just reached PC3 across routers R1 and R2, and PC3 replies. Does R2 need to ARP again?',
      options: [
        'Not if it already has the MAC in its ARP table from the first trip',
        'Yes, every packet needs a new ARP',
        'No, routers never use ARP',
        'Only if the TTL is low',
      ],
      answer: 0,
      explain: 'ARP results are cached. After the first exchange, the reply path already knows every MAC it needs.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'Same letter, new envelope at every stop. The postal service of the future.' },
    { speaker: 'mara', text: 'Where there is no map yet, we draw the roads by hand. Static routes.' },
  ],
}
