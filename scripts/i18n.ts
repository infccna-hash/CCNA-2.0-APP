// npm run i18n            counts what still needs a translation
// npm run i18n -- list fr [area]   prints the English strings with no French (or "ar") entry yet
//
// Areas: ui, undercity, market, highway, citadel, aicore, codex, labs, incidents, designs. Each has its own JSON file per language.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { mapCodex, mapDecision, mapDesign, mapDistrict, mapIncident, mapLab } from '../src/i18n/content'

const root = join(import.meta.dirname, '..')

/** Text that is the same in every language: commands, addresses, port names, acronyms. */
const keep = new Set<string>(JSON.parse(readFileSync(join(root, 'src/i18n/keep.json'), 'utf8')))
const technical = (s: string) => !/\b(?:to|or|is|am|my|An|The|By|As|Yes|Web)\b|\bA [A-Z]|GONE/.test(s) && !/[a-z]{3}/.test(s.replace(/\b(?:Mbps|Gbps|GHz|MHz|ms|km)\b/g, '')) && !/[A-Z]{3,} [A-Z]{2,}/.test(s)
export const sameEverywhere = (s: string) => keep.has(s) || technical(s)

/** Literal keys of t('...') and tn(n, '...', '...') in the source. */
function uiStrings(): string[] {
  const out = new Set<string>()
  const lit = String.raw`(?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")`
  const walk = (dir: string) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, f.name)
      if (f.isDirectory()) f.name !== 'i18n' && walk(p)
      else if (/\.tsx?$/.test(f.name)) {
        const src = readFileSync(p, 'utf8')
        for (const m of src.matchAll(new RegExp(String.raw`\bt\(\s*(${lit})`, 'g'))) out.add(new Function(`return ${m[1]}`)())
        for (const m of src.matchAll(new RegExp(String.raw`\btn\([^'"\n]*?,\s*${lit},\s*(${lit})`, 'g'))) out.add(new Function(`return ${m[1]}`)())
      }
    }
  }
  walk(join(root, 'src'))
  return [...out]
}

/** Every translatable English string, grouped by area. A string used twice is listed in the first area only. */
export async function strings(): Promise<Record<string, string[]>> {
  const { districts } = await import('../src/content')
  const { codex } = await import('../src/content/codex')
  const { decisionLabs, labs } = await import('../src/content/allLabs')
  const { incidents } = await import('../src/content/incidents')
  const { designs } = await import('../src/content/designs')
  const seen = new Set<string>()
  const collect = (run: (f: (s: string) => string) => void, skip = sameEverywhere) => {
    const out: string[] = []
    run((s) => {
      if (s.trim() && !seen.has(s) && !skip(s)) {
        seen.add(s)
        out.push(s)
      }
      return s
    })
    return out
  }
  return {
    ui: collect((f) => uiStrings().forEach(f), (s) => keep.has(s)),
    ...Object.fromEntries(districts.map((d) => [d.id, collect((f) => mapDistrict(d, f))])),
    codex: collect((f) => codex.forEach((n) => mapCodex(n, f))),
    labs: collect((f) => (labs.forEach((l) => mapLab(l, f)), decisionLabs.forEach((l) => mapDecision(l, f)))),
    incidents: collect((f) => incidents.forEach((i) => mapIncident(i, f))),
    designs: collect((f) => designs.forEach((m) => mapDesign(m, f))),
  }
}

export async function missing(lang: string): Promise<Record<string, string[]>> {
  const dir = join(root, 'src/i18n', lang)
  const have = new Set<string>()
  for (const f of existsSync(dir) ? readdirSync(dir) : [])
    if (f.endsWith('.json')) for (const k of Object.keys(JSON.parse(readFileSync(join(dir, f), 'utf8')))) have.add(k)
  return Object.fromEntries(Object.entries(await strings()).map(([a, list]) => [a, list.filter((s) => !have.has(s))]))
}

if (process.argv[1]?.endsWith('i18n.ts')) {
  const [cmd, lang, area] = process.argv.slice(2)
  if (cmd === 'list') {
    for (const [a, list] of Object.entries(await missing(lang)))
      if (!area || a === area) for (const s of list) console.log(JSON.stringify(s))
  } else
    for (const l of ['fr', 'ar']) {
      const m = await missing(l)
      console.log(l, Object.entries(m).map(([a, x]) => `${a} ${x.length}`).join(', '))
    }
}
