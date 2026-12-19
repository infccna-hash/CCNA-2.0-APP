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
