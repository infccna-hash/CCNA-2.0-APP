// Content types. Lessons live in src/content and are plain data,
// so new missions can be added without touching game code.

export type Challenge =
  | { type: 'mcq'; prompt: string; options: string[]; answer: number; explain: string }
  | { type: 'match'; prompt: string; pairs: [string, string][]; explain: string }
  | { type: 'order'; prompt: string; items: string[]; explain: string } // items listed in the correct order
  | {
      type: 'fill'
      prompt: string
      before: string
      after: string
      options: string[]
      answer: number
      explain: string
    }
  | { type: 'terminal'; prompt: string; device: string; accept: string[]; explain: string }
  | { type: 'sprint'; prompt: string; accept: string[]; seconds: number; explain: string }

export type ChallengeType = Challenge['type']

export interface Lesson {
  id: string
  title: string
  icon: string
  briefing: string
  teach: { title: string; body: string[]; example?: string }
  challenges: Challenge[]
  outro: Panel[]
}

export interface Panel {
  speaker: 'mara' | 'byte' | 'null' | 'narrator'
  text: string
}

export interface Boss {
  name: string
  title: string
  hp: number
  /** Each miss breaks one shield; the fight is lost when none are left. */
  shields: number
  /** 'all' draws questions from every district (the final exam); default is this district only. */
  pool?: 'all'
  seconds: number
  intro: Panel[]
  victory: Panel[]
  defeat: Panel[]
}

export interface District {
  id: string
  act: number
  name: string
  domain: string
  weight: string
  color: string
  available: boolean
  lessons: Lesson[]
  boss?: Boss
}

// ---------- Codex: the protocol tree ----------
export interface CodexStep {
  from: number // index into actors
  to: number
  label: string
}

export interface CodexNode {
  id: string
  name: string
  tag?: string // short badge, such as "TCP 22" or "L2"
  summary: string // one or two plain sentences
  facts?: string[]
  actors?: string[] // 2 or 3 boxes for the message-flow diagram
  steps?: CodexStep[]
  commands?: string[]
  lesson?: string // the mission that teaches it
  children?: CodexNode[]
}

// ---------- Troubleshooting labs ----------
export interface LabDevice {
  id: string
  name: string // hostname, used as the prompt
  kind: 'router' | 'switch' | 'pc' | 'server' | 'cloud'
  x: number // position in a 100 x 56 box
  y: number
  ip?: string
}

export interface LabShow {
  cmd: string // full IOS form; shortened keywords are accepted
  before: string
  after?: string // output once the fault is fixed (defaults to before)
}

export interface Lab {
  id: string
  title: string
  requires: string // lesson id that unlocks the lab
  district: string // district id, for colour and grouping
  briefing: Panel[]
  symptom: string
  devices: LabDevice[]
  links: { a: string; b: string; la?: string; lb?: string }[]
  /** Ping test: the devices the packet visits, there and back. */
  trip: string[]
  breakAt: number // index in trip where the packet dies while the fault is live
  pingCmd: string // shown in the ping panel, e.g. "PC1> ping 10.0.2.10"
  failText: string
  consoles: Record<string, LabShow[]>
  fix: {
    device: string
    context: string[] // config sub-mode command(s) that must be entered first, e.g. ["interface g0/1"]; [] = global config
    steps: string[][] // commands in order; each step lists accepted forms
    logs: string[] // console messages printed once fixed
    stepLogs?: string[][] // messages printed as each step lands
    traps?: { match: string[]; out: string }[] // common wrong moves, with an explanation
  }
  hints: [string, string, string]
  debrief: string
}

// ---------- Decision labs (AI & operations: no topology, a verdict) ----------
export interface DecisionScenario {
  title: string
  box: string // what the agent proposes, or the prompt situation, shown in a terminal box
  question: string
  options: { text: string; ok?: true; why: string }[] // exactly one ok
}

export interface DecisionLab {
  id: string
  kind: 'decision'
  title: string
  requires: string
  district: string
  briefing: Panel[]
  symptom: string
  scenarios: DecisionScenario[]
  debrief: string
}
