# CCNA 2.0: Neon Grid

A cyberpunk game for learning the Cisco CCNA (200-301 v2.0). A rogue AI called NULL has taken down the city's network. You are a netrunner taking it back one district at a time, through Duolingo-style missions.

**Play it:** https://infccna-hash.github.io/CCNA-2.0-APP/ (works on phones, and you can install it as an app)

## What's in this prototype

- Opening story, callsign, and comic-style cutscenes with Mara, Byte the drone, and NULL
- City map with a Duolingo-style path. All 5 acts are playable; each district opens after the previous boss falls
- 15 Undercity missions covering all 7 objectives of CCNA domain 1.0: network devices (routers, switches, firewalls and NGFWs, clients and servers), OSI and TCP/IP, cables and interfaces, pins and cable types with Auto MDI-X off plus fiber reach, the IOS CLI (modes, running vs startup config, enable secret), VLSM, wireless security and WLC setup (802.1X roles, EAP methods, WPA2/WPA3, WLC ports and interfaces, WLAN QoS), LAN and WAN architectures (star and mesh, two and three tier, spine-leaf, SOHO, VPNs, multihoming), IPv4, subnetting, IPv6, DHCP, wireless principles, hypervisors/VMs/containers, client IP settings on Windows, macOS and Linux
- Core-skill missions in later acts: Ethernet switching and ARP and DTP/VTP (Market), the life of a packet across routers (Highway), security concepts, NTP and QoS (Citadel)
- 6 challenge types: Decrypt (multiple choice), Link match, Packet order, Fill the config, Terminal (type Cisco IOS commands, keywords can be shortened like on a real router), Subnet sprint (timed)
- XP and ranks, Uplink streak, firewall hearts that recharge, practice runs, wrong answers that come back at the end of a mission
- Boss battle against the Blackout Bot: 14 questions, 12 hits to win, 3 shields (the third miss ends the fight)
- Animated: neon skyline that lights up per district, flowing map paths, sparks and combos on right answers, screen shake on misses, boss hit effects, confetti and count-ups on results (off when the device asks for reduced motion)
- Progress saved in the browser. Installable on a phone as a web app (PNG and maskable icons)

- Act 2, Market District: 9 missions covering all of CCNA domain 2.0 (VLANs, 802.1Q trunks, edge ports for phones/APs/hypervisors, SVIs and router on a stick, EtherChannel/LACP, CDP/LLDP, show-command troubleshooting, Rapid PVST+, PortFast and STP guards) and the VLAN Hopper boss
- Act 3, Highway Nexus: 8 missions covering all of CCNA domain 3.0 (reading the routing table, longest match and AD, IPv4/IPv6 static, default, host and floating static routes, single-area OSPFv2 and OSPFv3, DR/BDR, router ID, HSRP and VRRP) and the Loop Serpent boss
- Act 4, Citadel: 9 missions covering all of CCNA domain 4.0 (local users and SSH, AAA with TACACS+ and RADIUS, SCP/SFTP, NAT/PAT, DNS records, IPsec VPNs, standard/extended/named ACLs, DHCP snooping, DAI, port security, storm control, RA guard) and the Spoofer boss
- Act 5, AI Core: 6 missions covering all of CCNA domain 5.0 (agentic AI, prompting generative AI with data classification, management approaches from device-based to infrastructure as code, SNMP, Ansible, syslog) and the final NULL boss, which draws questions from the whole city
- Sound: synthesized WebAudio effects (no audio files), with its own mute button saved in progress
- Subnet Arcade: 60-second run of generated subnetting questions (hosts, masks, network and broadcast addresses, prefixes, subnet counts), best score saved; unlocks after Subnet Sprint
- Cable Match: 60-second tap-to-pair drill for the four copper Ethernet standards (speed, common name, IEEE standard, informal name), with a memory trick for the 802.3 letters. A wrong pair costs 3 seconds and shows the right one; the end screen lists what you mixed up. Open from the start, best score saved
- Speed Drills: four more 60-second matching drills on the same board. Port Rush (22 port numbers), Trust Issues (10 administrative distances), Hello, Neighbor (18 OSPF timers, addresses and defaults) and Root Access (18 spanning tree costs, timers and priorities). Each has a study sheet with a memory hook per line. Every line comes up once before any repeats, and the ones you mix up come back on the next board. Best score saved per drill. Tables in `src/game/drills.ts`
- Cable Run: 12 links per run (PC, server, router, firewall, switch; 2 m to 30 km). Auto MDI-X is off, so pick straight-through, crossover, multimode or single-mode fiber. Each answer explains the choice and draws the pin map (TX 1-2 vs 3-6). Open from the start, best score saved
- Weak spots: every question you miss in a mission or boss fight goes into a review deck and comes back on a spaced schedule (same day, then 1, 3, 7, 16 and 35 days) until it graduates. Shows memory strength per box and your weakest missions; due count badge on the map; carried across devices by transfer codes.
- Mock exam: timed, mixed questions from all five domains in the official weights (25/25/20/20/10). Full (100 questions, 120 minutes, the real exam's time), half (50, 60 min) and quick (20, 24 min). No feedback and no going back until the end; closing the app keeps the exam but not the clock. The report gives a readiness score, a score per domain, your weakest topics with a practice button, and every mistake explained. "Exam ready" needs 85% overall and 70% in every domain on a full or half exam: our own target, since Cisco does not publish the pass mark. Misses go to Weak spots, the next exam avoids the last one's questions, and scores travel in transfer codes. Code in src/game/exam.ts
- Daily quests: three goals a day with XP rewards, picked from the date and stored on the device
- The Codex: every CCNA 200-301 v2.0 topic as an expandable tree (7 branches, 54 topics including AI & operations). Tap one to open it: what it does, ports and numbers, an animated message-flow diagram, the IOS commands and the mission that trains it. Searchable; the counter only counts real topics.
- Field Labs: 29 troubleshooting simulations covering all 5 exam domains (cabling and duplex, IPv6 RAs, DHCP relay and pools, wireless AP trunks, VLANs, voice VLAN, trunks and native VLAN, router-on-a-stick, SVIs, EtherChannel, STP root, static/default/floating routes, OSPF, HSRP, SSH, DNS, NAT, ACLs, DHCP snooping, port security, SNMP, syslog). Clickable topology, a live IOS-style console on each device (modes, shortened keywords, interface ranges, real show output), an end-to-end test that animates the packet, 3 hints and XP. Each lab unlocks with its mission.
- Blackout Runs: harder labs with 2 to 4 faults at once and a countdown (6 to 14 minutes). Six networks (VLANs and trunks, router-on-a-stick, static routes, OSPF, switch management, and a mix of all of it), each with a pool of 6 to 9 faults drawn at random per run. They run on the Free Build engine, so any repair that really works counts. A design sheet to compare against, a test for every service, 3 hints aimed at faults that are still live, a debrief of each fault, and best times that travel in transfer codes. Code in `src/content/incidents.ts` and `src/game/incident.ts`.
- Free Build: an empty canvas for up to 12 routers, switches and PCs. Place, drag, cable (first free port, link lights) and delete them, then configure each one from its own console: interfaces and subinterfaces, VLANs, access and trunk ports with allowed lists, SVIs and ip default-gateway, static and floating routes, OSPF (network statements or per-interface, passive interfaces, router-id, area checks), with show ip interface brief / ip route / ip ospf neighbor / vlan brief / interfaces trunk / cdp neighbors / running-config, the | include, exclude, begin and section filters, and no forms to undo settings. Native VLAN routing via encapsulation dot1q N native; routing loops answer TTL expired in transit. Ping and traceroute (IOS and Windows style) walk the real network both ways and animate on the canvas. Six build goals give XP (switched LAN, two subnets, router on a stick, static routes across three routers, OSPF across three routers, remote switch management). The layout stays on the device; cleared goals travel in transfer codes. Code in src/game/sandbox/.
- Design Missions: a client gives you needs, a block of addresses, a budget and a two-year growth plan. You choose the topology and the subnets and build it on the Free Build engine. The stress test then checks the plan (subnet sizes, overlaps, broadcast domains), pings everything, really plugs in new devices, and cuts cables or kills routers one at a time. It never compares with a model answer: any design that holds wins. Five missions (VLSM and VLANs, a switch ring, three towns on leased lines, two internet providers, and all of it at once). Stars for holding, for a lean bill and for passing within two tests; a review names the single points of failure you left. Drafts stay on the device; results travel in transfer codes. Missions in `src/content/designs.ts`, engine in `src/game/design.ts`.
- Decision labs (blueprint 5.1 and 5.2): Agent on a Leash and Prompt Forge, 6 scenarios each. A proposal or situation in a terminal box, four choices, and why each one is right or bites. XP drops with each wrong call.
- Light mode: a switch on the city map, remembered on the device (not part of transfer codes). Dark is the default. Terminals stay dark in both
- Save transfer code: copy your progress from one device and paste it on another. No account or server needed

## Run it

```bash
npm install
npm run dev        # local dev server
npm run build      # site in dist/ (deployed to GitHub Pages on push to main)
npm run build:single  # one self-contained HTML file in dist-single/
```

## Add content

Missions are plain data in `src/content/`. Each district follows one domain of the CCNA exam topics. Copy `undercity.ts` to start a new district, then add it to `src/content/index.ts`.

## Languages

The game runs in English, Arabic and French: menus, story, missions, bosses, Codex, Field Labs, Speed Drills, mock exam, Blackout Runs and Design Missions. The picker is on the title screen and on the city map. Arabic is laid out right to left.

- English is the source. Code calls `t('English text')`, or `tn(n, 'one', 'many')` for plurals, and content files stay in English.
- Translations are in `src/i18n/ar/*.json` and `src/i18n/fr/*.json`, keyed by the English text. A missing entry shows in English.
- After you add or change English text, `npm run i18n` counts what is missing and `npm run i18n -- list fr` (or `ar`) prints it.
- IOS commands, console output, protocol names and terms such as trunk or root port stay in English on purpose, because the exam and real devices use them.

## Colours and light mode

Both themes are token sets in `src/index.css`; `src/game/theme.ts` flips `data-theme` on the page. Use the token classes (`text-cyan`, `bg-panel`, `text-white/60`) or `var(--color-…)` in inline styles and SVG, never a raw hex, and a new screen works in both. For a see-through colour use `fade(color, percent)` or `ink(percent)`. `bg-black` marks a terminal, which stays dark.

## Tests

`npm test` runs the Node test runner over `tests/` (via jiti, with an in-memory localStorage): the spaced-repetition schedule and merge, transfer codes and save merging, IOS command matching, daily quest picking across 3 years of dates, the Cable Match table and boards, the speed drill tables and dealing, Cable Run answers (copper by device kind, fiber by distance, the Day 2 lab key), core-skill mission placement and VLSM math, content and Codex integrity, the mock exam (domain mix, marking for every question, clock, report, verdicts, resume), every lab (show commands, the fix in full and abbreviated form, alternatives and traps), the Blackout Runs (every possible fault draw is broken at the start, needs every repair, and is solved by them in any order), the Design Missions (a design that holds for each, and the classic wrong ones with the check that catches them), and the Free Build network (VLAN isolation, trunk allowed lists, router-on-a-stick, static routes and return paths, OSPF area matching and AD, SVI management, console errors), and the theme (default, storage, light tokens complete and readable). CI runs it before every deploy.
