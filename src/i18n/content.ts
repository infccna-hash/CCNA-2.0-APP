import type { DesignMission } from '../game/design'
import type { Incident } from '../game/incident'
import type { Boss, Challenge, CodexNode, DecisionLab, District, Lab, Lesson, Panel } from '../game/types'
import { getLang, t } from '.'

// Which fields of the content files are text for the player. Everything else (accepted commands,
// console output, device names, ids) is left alone. The same functions translate the content and
// list its strings for the i18n check.

type Tr = (en: string) => string

/** The gap of a "fill" question is part of its key, so a translation can move it. */
export const GAP = '___'
export const fillKey = (c: { before: string; after: string }) => `${c.before} ${GAP} ${c.after}`

const panels = (ps: Panel[], f: Tr): Panel[] => ps.map((p) => ({ ...p, text: f(p.text) }))

function challenge(c: Challenge, f: Tr): Challenge {
  const base = { prompt: f(c.prompt), explain: f(c.explain) }
  switch (c.type) {
    case 'mcq':
      return { ...c, ...base, options: c.options.map(f) }
    case 'fill': {
      const [before, after = ''] = f(fillKey(c)).split(GAP)
      return { ...c, ...base, before: before.trimEnd(), after: after.trimStart(), options: c.options.map(f) }
    }
    case 'order':
      return { ...c, ...base, items: c.items.map(f) }
    case 'match':
      return { ...c, ...base, pairs: c.pairs.map(([a, b]) => [f(a), f(b)]) }
    default:
      return { ...c, ...base }
  }
}

const lesson = (l: Lesson, f: Tr): Lesson => ({
  ...l,
  title: f(l.title),
  briefing: f(l.briefing),
  teach: { title: f(l.teach.title), body: l.teach.body.map(f), example: l.teach.example && f(l.teach.example) },
  challenges: l.challenges.map((c) => challenge(c, f)),
  outro: panels(l.outro, f),
})

const boss = (b: Boss, f: Tr): Boss => ({
  ...b,
  name: f(b.name),
  title: f(b.title),
  intro: panels(b.intro, f),
  victory: panels(b.victory, f),
  defeat: panels(b.defeat, f),
})

export const mapDistrict = (d: District, f: Tr): District => ({
  ...d,
  name: f(d.name),
  domain: f(d.domain),
  lessons: d.lessons.map((l) => lesson(l, f)),
  boss: d.boss && boss(d.boss, f),
})

export const mapCodex = (n: CodexNode, f: Tr): CodexNode => ({
  ...n,
  name: f(n.name),
  summary: f(n.summary),
  facts: n.facts?.map(f),
  actors: n.actors?.map(f),
  steps: n.steps?.map((s) => ({ ...s, label: f(s.label) })),
  children: n.children?.map((k) => mapCodex(k, f)),
})

export const mapLab = (l: Lab, f: Tr): Lab => ({
  ...l,
  title: f(l.title),
  briefing: panels(l.briefing, f),
  symptom: f(l.symptom),
  fix: { ...l.fix, traps: l.fix.traps?.map((x) => ({ ...x, out: f(x.out) })) },
  hints: [f(l.hints[0]), f(l.hints[1]), f(l.hints[2])],
  debrief: f(l.debrief),
})

export const mapIncident = (i: Incident, f: Tr): Incident => ({
  ...i,
  title: f(i.title),
  brief: f(i.brief),
  ticket: i.ticket.map(f),
  faults: i.faults.map((x) => ({ ...x, title: f(x.title), hint: f(x.hint), why: f(x.why) })),
  checks: i.checks.map((c) => ({ ...c, label: f(c.label) })),
})

export const mapDesign = (m: DesignMission, f: Tr): DesignMission => ({
  ...m,
  title: f(m.title),
  brief: f(m.brief),
  needs: m.needs.map(f),
  hints: [f(m.hints[0]), f(m.hints[1]), f(m.hints[2])],
  review: m.review.map(f),
})

export const mapDecision = (l: DecisionLab, f: Tr): DecisionLab => ({
  ...l,
  title: f(l.title),
  briefing: panels(l.briefing, f),
  symptom: f(l.symptom),
  scenarios: l.scenarios.map((s) => ({
    ...s,
    title: f(s.title),
    box: f(s.box),
    question: f(s.question),
    options: s.options.map((o) => ({ ...o, text: f(o.text), why: f(o.why) })),
  })),
  debrief: f(l.debrief),
})

/** Translate a list of content with one of the map functions above. English passes through untouched. */
export function localize<T>(items: T[], map: (x: T, f: Tr) => T): T[] {
  return getLang() === 'en' ? items : items.map((x) => map(x, (en) => t(en)))
}
