import type { District } from '../game/types'
import { citadel } from './citadel'
import { highway } from './highway'
import { market } from './market'
import { undercity } from './undercity'

// Districts follow the CCNA 200-301 v2.0 exam domains.
// Act 5 is a placeholder until their content is written.
const locked = (
  id: string,
  act: number,
  name: string,
  domain: string,
  weight: string,
  color: string,
): District => ({ id, act, name, domain, weight, color, available: false, lessons: [] })

export const districts: District[] = [
  undercity,
  market,
  highway,
  citadel,
  locked('aicore', 5, 'AI Core', 'AI, and Network Operations and Management', '10%', '#ff6b2b'),
]

export const allLessons = districts.flatMap((d) => d.lessons)
