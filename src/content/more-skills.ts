import type { Lesson } from '../game/types'

// Five more missions: NTP, QoS, LAN and WAN architectures, security concepts, and wireless security
// with WLC setup. Written for Neon Grid.

export const ntpLesson: Lesson = {
  id: 'c5-ntp',
  title: 'Clockwork',
  icon: '◷',
  briefing: 'NULL is shifting the clocks. Logs from different towers no longer line up, so nobody can trace the break-in. Sync every clock.',
  teach: {
    title: 'NTP',
    body: [
      'Matching clocks let you line up logs from many devices, and certificates and some logins fail when time is wrong. NTP keeps them in sync over UDP port 123.',
      'Stratum is the distance from a reference clock. Stratum 0 is the atomic or GPS clock, stratum 1 servers connect straight to it, and each hop adds one. 16 means unsynchronized.',
      'A router can be an NTP client (ntp server <ip>), a server for others, or both. ntp master makes it trust its own clock, stratum 8 by default.',
      'ntp peer syncs two devices with each other (symmetric active). Authentication: ntp authenticate, ntp authentication-key, ntp trusted-key.',
      'The software clock runs while the device is on. The hardware calendar keeps time when it is off. clock timezone sets the offset from UTC.',
    ],
    example: 'R1(config)# ntp server 10.0.0.1\nR1(config)# clock timezone CET 1\nR1# show ntp associations',
  },
  challenges: [
    {
      type: 'mcq',
      prompt: 'Which transport and port does NTP use?',
      options: ['UDP 123', 'TCP 123', 'UDP 161', 'TCP 22'],
      answer: 0,
      explain: 'NTP is UDP 123. SNMP is UDP 161, SSH is TCP 22.',
    },
    {
      type: 'mcq',
      prompt: 'R1 syncs to a server that is stratum 2. What stratum is R1?',
      options: ['3', '2', '1', '16'],
      answer: 0,
      explain: 'Each hop away from the reference clock adds one. A client of a stratum 2 server is stratum 3.',
    },
    {
      type: 'terminal',
      prompt: 'Make R1 sync its clock to the NTP server at 10.0.0.1.',
      device: 'R1(config)#',
      accept: ['ntp server 10.0.0.1'],
      explain: 'ntp server <address> makes the router a client of that server. Add more than one for redundancy.',
    },
    {
      type: 'match',
      prompt: 'Match each stratum to what it means.',
      pairs: [
        ['Stratum 0', 'The reference clock itself (atomic, GPS)'],
        ['Stratum 1', 'Server wired straight to a reference clock'],
        ['Stratum 16', 'Not synchronized'],
      ],
      explain: 'Lower is closer to the source of truth. 16 is the "I don\u2019t know the time" value.',
    },
    {
      type: 'fill',
      prompt: 'No internet clock here. Make R1 the authority for the lab.',
      before: 'R1(config)#',
      after: '',
      options: ['ntp master', 'ntp server', 'clock set', 'ntp peer'],
      answer: 0,
      explain: 'ntp master tells R1 to serve its own clock to others, at stratum 8 unless you give a number.',
    },
    {
      type: 'mcq',
      prompt: 'Why do security teams care about NTP?',
      options: [
        'Without matching clocks, logs from different devices cannot be lined up to trace an attack',
        'NTP encrypts all traffic',
        'NTP blocks port scans',
        'NTP assigns IP addresses',
      ],
      answer: 0,
      explain: 'Timestamps only help if every device agrees on the time. Certificates also check validity dates.',
    },
    {
      type: 'terminal',
      prompt: 'Check which NTP servers R1 is talking to and which one it picked.',
      device: 'R1#',
      accept: ['show ntp associations', 'sh ntp associations', 'sh ntp assoc', 'show ntp assoc', 'sh ntp as'],
      explain:
        'show ntp associations lists each server and its stratum, and marks the one in use with *. show ntp status shows if the clock is synchronized.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'Every clock agrees. NULL\u2019s alibi just fell apart.' },
    { speaker: 'mara', text: 'Next problem: the voice line keeps breaking up. Fix the priorities.' },
  ],
}

export const qosLesson: Lesson = {
  id: 'c5-qos',
  title: 'Fast Lane Pass',
  icon: '⇶',
  briefing: 'Rebel voice calls stutter every time someone downloads a file. Teach the network who goes first.',
  teach: {
    title: 'Quality of service',
    body: [
      'Voice is fragile. Aim for under 150 ms one-way delay, under 30 ms jitter (variation in delay), and under 1% loss. A file download can wait.',
      'QoS starts with classification (deciding what traffic is) and marking (writing that into the packet). DSCP is 6 bits in the IP header. EF (46) is for voice, AF classes for other important traffic, 0 is best effort.',
      'Layer 2 has its own 3-bit mark, PCP (often called CoS), inside the 802.1Q tag. The trust boundary is where the network starts believing the marks it receives, usually the IP phone or the access switch.',
      'Queuing decides who leaves first when a link is busy. LLQ gives voice a strict priority queue and shares the rest by class (CBWFQ).',
      'Policing drops (or re-marks) traffic over a rate. Shaping holds the excess in a buffer and sends it later. Full queues tail-drop; WRED drops some TCP traffic early to avoid every flow slowing at once.',
    ],
    example: 'Voice: DSCP EF (46), PCP 5, priority queue.\nBulk download: best effort, can be shaped.',
  },
  challenges: [
    {
      type: 'match',
      prompt: 'Match each voice limit to its usual target.',
      pairs: [
        ['One-way delay', 'Under 150 ms'],
        ['Jitter', 'Under 30 ms'],
        ['Loss', 'Under 1%'],
      ],
      explain: 'Past these, calls start to echo, stutter or drop words.',
    },
    {
      type: 'mcq',
      prompt: 'Which DSCP marking is meant for voice?',
      options: ['EF (46)', 'AF11 (10)', 'CS1 (8)', '0 (best effort)'],
      answer: 0,
      explain: 'EF, Expedited Forwarding, is 46. It tells every hop to send this traffic with low delay.',
    },
    {
      type: 'mcq',
      prompt: 'What is the difference between policing and shaping?',
      options: [
        'Policing drops or re-marks the excess; shaping buffers it and sends it later',
        'Shaping drops the excess; policing buffers it',
        'They are the same thing',
        'Policing works on Layer 2 only',
      ],
      answer: 0,
      explain: 'Both limit the rate. Policing is harsh (drop now). Shaping is gentle (wait in a queue).',
    },
    {
      type: 'mcq',
      prompt: 'Which queuing method gives voice a strict priority queue?',
      options: ['LLQ', 'FIFO', 'Tail drop', 'WRED'],
      answer: 0,
      explain: 'Low Latency Queuing adds a priority queue to class-based queuing. Voice always goes first, up to a limit.',
    },
    {
      type: 'fill',
      prompt: 'Complete the intel.',
      before: 'The 3-bit priority value in the 802.1Q tag is the',
      after: '(often called CoS).',
      options: ['PCP', 'DSCP', 'TTL', 'FCS'],
      answer: 0,
      explain: 'PCP lives in the Layer 2 tag, so it disappears at a router. DSCP lives in the IP header and survives the trip.',
    },
    {
      type: 'mcq',
      prompt: 'Where should the trust boundary usually sit?',
      options: ['At the IP phone or the access switch port', 'At the internet edge router', 'In the data center core', 'On the user\u2019s PC'],
      answer: 0,
      explain: 'Mark traffic as close to the source as you can trust. A user\u2019s PC could mark its downloads as voice.',
    },
    {
      type: 'mcq',
      prompt: 'Many TCP flows slow down and speed up together after a queue fills. What tool prevents that?',
      options: ['WRED', 'Tail drop', 'CDP', 'PortFast'],
      answer: 0,
      explain: 'Tail drop hits every flow at once (TCP global synchronization). WRED drops a few packets early and spreads the slowdowns out.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'Voice first, downloads wait. The calls are crystal clear. Mostly people complaining about me.' },
    { speaker: 'mara', text: 'The outposts still talk in the open. Dig tunnels.' },
  ],
}

export const architectureLesson: Lesson = {
  id: 'u8-architecture',
  title: 'City Planning',
  icon: '⌗',
  briefing:
    'The rebels are rebuilding the grid from scratch. Pick the right shape for the campus, the data center, the home office and the links between them.',
  teach: {
    title: 'LAN and WAN architectures',
    body: [
      'Star: everything connects to one central device. Full mesh: every device connects to every other. Partial mesh: some extra links for redundancy.',
      'Three-tier campus: access (end hosts plug in), distribution (joins access switches, policies), core (fast backbone). Two-tier, or collapsed core, merges distribution and core for smaller sites.',
      'Spine-leaf data center: every leaf connects to every spine, never leaf to leaf or spine to spine. Any server is the same number of hops from any other.',
      'SOHO (small office, home office): one box usually does router, switch, access point and firewall.',
      'WAN options: internet links (DSL, cable, fiber, 4G/5G) with VPNs on top, or private services like MPLS. Site-to-site VPNs join offices; remote-access VPNs join single users.',
    ],
    example: 'Campus: access -> distribution -> core\nData center: leaf <-> every spine',
  },
  challenges: [
    {
      type: 'order',
      prompt: 'Three-tier campus: from where hosts plug in to the backbone.',
      items: ['Access', 'Distribution', 'Core'],
      explain: 'Access connects users, distribution aggregates access switches, core moves traffic fast between distribution blocks.',
    },
    {
      type: 'mcq',
      prompt: 'In a spine-leaf design, what is a leaf switch connected to?',
      options: ['Every spine switch', 'Only one spine', 'Every other leaf', 'Nothing but servers'],
      answer: 0,
      explain: 'Each leaf links to every spine. Leaves never link to each other, so every path is leaf, spine, leaf.',
    },
    {
      type: 'mcq',
      prompt: 'What is a collapsed core?',
      options: [
        'A two-tier design where distribution and core are one layer',
        'A core switch that failed',
        'A mesh with no core at all',
        'A data center with no spines',
      ],
      answer: 0,
      explain: 'Smaller campuses do not need a separate core, so distribution switches do both jobs.',
    },
    {
      type: 'match',
      prompt: 'Match each topology to its shape.',
      pairs: [
        ['Star', 'Everything links to one center'],
        ['Full mesh', 'Every device links to every other'],
        ['Partial mesh', 'Some extra links for backup'],
      ],
      explain: 'A full mesh of n devices needs n(n-1)/2 links, so it is usually kept for a few core devices.',
    },
    {
      type: 'mcq',
      prompt: 'A home office has one box with Wi-Fi, four LAN ports and an internet port. What design is that?',
      options: ['SOHO', 'Spine-leaf', 'Three-tier campus', 'MPLS'],
      answer: 0,
      explain: 'SOHO devices combine router, switch, access point and firewall in one unit.',
    },
    {
      type: 'match',
      prompt: 'Match each VPN to who it joins.',
      pairs: [
        ['Site-to-site VPN', 'Two offices, always on'],
        ['Remote-access VPN', 'One user\u2019s device, on demand'],
      ],
      explain: 'Site-to-site runs between gateways (routers or firewalls). Remote access runs from a client app on the user\u2019s device.',
    },
    {
      type: 'mcq',
      prompt: 'An office has one internet link to each of two different providers. What is that called?',
      options: ['Multihomed', 'Single-homed', 'Dual-homed', 'Collapsed core'],
      answer: 0,
      explain: 'Single-homed: one link, one ISP. Dual-homed: two links, one ISP. Multihomed: links to two ISPs. Dual multihomed: two links to each.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'Campus, data center, home office. You just zoned a whole city.' },
    { speaker: 'mara', text: "Last check before the power node: our runners' own laptops. If their settings are wrong, nothing works." },
  ],
}

export const securityLesson: Lesson = {
  id: 'c0-security',
  title: 'Threat Board',
  icon: '⚠',
  briefing: 'Before you build defenses, know the enemy. NULL has every trick in the book. Name them.',
  teach: {
    title: 'Security concepts',
    body: [
      'The CIA triad: confidentiality (only the right people read it), integrity (nobody changes it unnoticed), availability (it works when needed).',
      'A vulnerability is a weakness. An exploit is the thing that uses it. A threat is the chance of that happening. A mitigation reduces the risk.',
      'Common attacks: DoS and DDoS (flood a target), spoofing (fake an address), reflection and amplification (bounce big replies at a victim), man-in-the-middle, reconnaissance, malware (virus, worm, trojan).',
      'Social engineering targets people: phishing (fake emails), spear phishing (one target), whaling (executives), vishing (voice), smishing (SMS), tailgating (following someone through a door).',
      'Multi-factor authentication uses two or more of: something you know, have, or are. AAA: authentication (who), authorization (what you may do), accounting (what you did).',
    ],
    example: 'Password + phone app code = MFA.  Password + PIN = still one factor (both "know").',
  },
  challenges: [
    {
      type: 'match',
      prompt: 'Match each part of the CIA triad.',
      pairs: [
        ['Confidentiality', 'Only the right people can read it'],
        ['Integrity', 'Nobody changes it unnoticed'],
        ['Availability', 'It works when it is needed'],
      ],
      explain: 'Encryption protects confidentiality, hashes protect integrity, redundancy and DoS defense protect availability.',
    },
    {
      type: 'match',
      prompt: 'Match each term.',
      pairs: [
        ['Vulnerability', 'A weakness in the system'],
        ['Exploit', 'Something that uses the weakness'],
        ['Mitigation', 'What reduces the risk'],
      ],
      explain: 'The threat is the chance that someone uses the exploit against the vulnerability.',
    },
    {
      type: 'mcq',
      prompt: 'Which pair counts as multi-factor authentication?',
      options: ['A password and a code from a phone app', 'A password and a PIN', 'Two passwords', 'A username and a password'],
      answer: 0,
      explain: 'MFA needs different kinds: know, have, are. A password and a PIN are both "something you know".',
    },
    {
      type: 'match',
      prompt: 'Name the malware.',
      pairs: [
        ['Virus', 'Needs a host file and a user to spread'],
        ['Worm', 'Spreads across the network by itself'],
        ['Trojan', 'Pretends to be useful software'],
      ],
      explain: 'Worms are the fastest to spread because they need no user action.',
    },
    {
      type: 'mcq',
      prompt: 'An email aimed only at the CFO asks for an urgent wire transfer. What attack is it?',
      options: ['Whaling', 'Smishing', 'Tailgating', 'A worm'],
      answer: 0,
      explain: 'Whaling is phishing aimed at a senior executive. Smishing uses SMS, tailgating is physical.',
    },
    {
      type: 'mcq',
      prompt: 'Attackers send small DNS queries with the victim\u2019s spoofed address, and huge replies flood the victim. What is that?',
      options: ['A reflection and amplification attack', 'A man-in-the-middle attack', 'Reconnaissance', 'A trojan'],
      answer: 0,
      explain: 'The servers reflect the traffic, and each small query triggers a much larger reply: amplification.',
    },
    {
      type: 'match',
      prompt: 'Match each part of AAA.',
      pairs: [
        ['Authentication', 'Who are you?'],
        ['Authorization', 'What may you do?'],
        ['Accounting', 'What did you do?'],
      ],
      explain: 'A AAA server (RADIUS or TACACS+) can do all three for every device login.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'Threat board full. NULL looks less scary when every trick has a name.' },
    { speaker: 'mara', text: 'Good. Now lock down who can log into the Citadel\u2019s devices.' },
  ],
}

export const wlanSecLesson: Lesson = {
  id: 'u7-wlan-security',
  title: 'Locked Airwaves',
  icon: '⌔',
  briefing:
    'NULL is listening to rebel Wi-Fi. Lock the air down: strong authentication, strong encryption, and a controller that keeps every AP in line.',
  teach: {
    title: 'Wireless security and WLC setup',
    body: [
      '802.1X has three roles: the supplicant (the client), the authenticator (the AP or WLC) and the authentication server (RADIUS). EAP carries the login.',
      'EAP methods: EAP-TLS needs certificates on both sides. PEAP only needs a server certificate and protects a password login in a tunnel. EAP-FAST uses a PAC instead of certificates. LEAP is old and broken.',
      'Encryption and integrity: TKIP (WPA, retired), CCMP with AES (WPA2), GCMP (WPA3). WPA3 also requires protected management frames and uses SAE for personal mode.',
      'WLC ports: the service port (out-of-band management), the distribution system port (to the switch, a trunk, often bundled with LAG), console and redundancy ports.',
      'WLC interfaces: management (talks to the APs over CAPWAP), dynamic interfaces (each one maps a WLAN to a VLAN), virtual interface (for web login and DHCP relay).',
      'Creating a WLAN: a profile name and SSID, the dynamic interface (VLAN) to use, a security mode (WPA2/WPA3, PSK or 802.1X), and a QoS level: Platinum for voice, Gold for video, Silver best effort (default), Bronze background.',
    ],
    example: 'SSID "REBEL-STAFF" -> dynamic interface VLAN 20 -> WPA3-Enterprise (802.1X) -> QoS Silver',
  },
  challenges: [
    {
      type: 'match',
      prompt: 'Match each 802.1X role.',
      pairs: [
        ['Supplicant', 'The client asking to join'],
        ['Authenticator', 'The AP or WLC passing the login on'],
        ['Authentication server', 'RADIUS checking the login'],
      ],
      explain: 'The authenticator does not decide. It relays EAP between the client and the RADIUS server.',
    },
    {
      type: 'mcq',
      prompt: 'Which EAP method needs a certificate on the client AND the server?',
      options: ['EAP-TLS', 'PEAP', 'EAP-FAST', 'LEAP'],
      answer: 0,
      explain: 'EAP-TLS is mutual certificate authentication. PEAP only needs the server certificate.',
    },
    {
      type: 'match',
      prompt: 'Match each WPA version to its encryption.',
      pairs: [
        ['WPA', 'TKIP'],
        ['WPA2', 'CCMP (AES)'],
        ['WPA3', 'GCMP'],
      ],
      explain: 'TKIP was a stopgap and is retired. WPA2 uses AES in CCMP mode. WPA3 adds GCMP, SAE and protected management frames.',
    },
    {
      type: 'mcq',
      prompt: 'Which WLC interface maps a WLAN to a VLAN?',
      options: ['A dynamic interface', 'The management interface', 'The virtual interface', 'The service port'],
      answer: 0,
      explain: 'Each dynamic interface sits in one VLAN. Point a WLAN at it and its clients land in that VLAN.',
    },
    {
      type: 'mcq',
      prompt: 'Which WLC port is for out-of-band management only?',
      options: ['Service port', 'Distribution system port', 'Redundancy port', 'Any AP port'],
      answer: 0,
      explain: 'The service port carries management traffic only. Client traffic goes through the distribution system ports.',
    },
    {
      type: 'match',
      prompt: 'Match each WLAN QoS level to its traffic.',
      pairs: [
        ['Platinum', 'Voice'],
        ['Gold', 'Video'],
        ['Silver', 'Best effort (default)'],
        ['Bronze', 'Background'],
      ],
      explain: 'Silver is the default. Raise it to Platinum on a voice WLAN.',
    },
    {
      type: 'mcq',
      prompt: 'What does WPA3 require that WPA2 only offered as an option?',
      options: ['Protected management frames (PMF)', 'TKIP', 'WEP keys', 'An open SSID'],
      answer: 0,
      explain: 'PMF stops attackers from forging deauthentication frames to kick clients off. WPA3 makes it mandatory.',
    },
  ],
  outro: [
    { speaker: 'byte', text: 'Airwaves locked. NULL hears static now. Rude static.' },
    { speaker: 'mara', text: 'NULL is hiding inside our servers, in machines that do not physically exist. Virtual ones.' },
  ],
}
