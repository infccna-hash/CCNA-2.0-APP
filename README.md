# CCNA 2.0: Neon Grid

A cyberpunk game for learning the Cisco CCNA (200-301 v2.0). A rogue AI called NULL has taken down the city's network. You are a netrunner taking it back one district at a time, through Duolingo-style missions.

**Play it:** https://infccna-hash.github.io/CCNA-2.0-APP/ (works on phones, and you can install it as an app)

## What's in this prototype

- Opening story, callsign, and comic-style cutscenes with Mara, Byte the drone, and NULL
- City map with a Duolingo-style path. Act 1 (Undercity) is playable, Acts 2 to 5 are locked
- 9 missions covering all 7 objectives of CCNA domain 1.0: OSI and TCP/IP, cables and interfaces, IPv4, subnetting, IPv6, DHCP, wireless principles, hypervisors/VMs/containers, client IP settings on Windows, macOS and Linux
- 6 challenge types: Decrypt (multiple choice), Link match, Packet order, Fill the config, Terminal (type Cisco IOS commands, keywords can be shortened like on a real router), Subnet sprint (timed)
- XP and ranks, Uplink streak, firewall hearts that recharge, practice runs, wrong answers that come back at the end of a mission
- Boss battle against the Blackout Bot: 14 questions, 12 hits to win, 3 shields (the third miss ends the fight)
- Progress saved in the browser. Installable on a phone as a web app (PNG and maskable icons)

## Run it

```bash
npm install
npm run dev        # local dev server
npm run build      # site in dist/ (deployed to GitHub Pages on push to main)
npm run build:single  # one self-contained HTML file in dist-single/
```

## Add content

Missions are plain data in `src/content/`. Each district follows one domain of the CCNA exam topics. Copy `undercity.ts` to start a new district, then add it to `src/content/index.ts`.
