# CCNA 2.0: Neon Grid

A cyberpunk game for learning the Cisco CCNA (200-301 v2.0). A rogue AI called NULL has taken down the city's network. You are a netrunner taking it back one district at a time, through Duolingo-style missions.

**Play it:** https://infccna-hash.github.io/CCNA-2.0-APP/ (works on phones, and you can install it as an app)

## What's in this prototype

- Opening story, callsign, and comic-style cutscenes with Mara, Byte the drone, and NULL
- City map with a Duolingo-style path. Act 1 (Undercity) and Act 2 (Market District) are playable; each district opens after the previous boss falls. Acts 3 to 5 are locked
- 9 missions covering all 7 objectives of CCNA domain 1.0: OSI and TCP/IP, cables and interfaces, IPv4, subnetting, IPv6, DHCP, wireless principles, hypervisors/VMs/containers, client IP settings on Windows, macOS and Linux
- 6 challenge types: Decrypt (multiple choice), Link match, Packet order, Fill the config, Terminal (type Cisco IOS commands, keywords can be shortened like on a real router), Subnet sprint (timed)
- XP and ranks, Uplink streak, firewall hearts that recharge, practice runs, wrong answers that come back at the end of a mission
- Boss battle against the Blackout Bot: 14 questions, 12 hits to win, 3 shields (the third miss ends the fight)
- Progress saved in the browser. Installable on a phone as a web app (PNG and maskable icons)

- Act 2, Market District: 9 missions covering all of CCNA domain 2.0 (VLANs, 802.1Q trunks, edge ports for phones/APs/hypervisors, SVIs and router on a stick, EtherChannel/LACP, CDP/LLDP, show-command troubleshooting, Rapid PVST+, PortFast and STP guards) and the VLAN Hopper boss
- Optional accounts (email sign-in link), cloud saves and a weekly XP league, powered by Supabase

## Turn on accounts and the league (optional)

The game runs fully offline without this. To add accounts:

1. Create a free project at supabase.com.
2. In its SQL Editor, run `supabase/schema.sql`.
3. In Authentication → URL Configuration, set Site URL to `https://infccna-hash.github.io/CCNA-2.0-APP/` and add it under Redirect URLs.
4. In this repo, open Settings → Secrets and variables → Actions → Variables and add `VITE_SUPABASE_URL` (Project URL) and `VITE_SUPABASE_ANON_KEY` (the anon public key, from Project Settings → API). Both are public by design; row level security protects the data.
5. Re-run the Deploy workflow.

## Run it

```bash
npm install
npm run dev        # local dev server
npm run build      # site in dist/ (deployed to GitHub Pages on push to main)
npm run build:single  # one self-contained HTML file in dist-single/
```

## Add content

Missions are plain data in `src/content/`. Each district follows one domain of the CCNA exam topics. Copy `undercity.ts` to start a new district, then add it to `src/content/index.ts`.
