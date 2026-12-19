import type { District } from '../game/types'
import { highway } from './highway'
import { market } from './market'
import { undercity } from './undercity'

// Districts follow the CCNA 200-301 v2.0 exam domains.
// Acts 4 and 5 are placeholders until their content is written.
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
  locked('citadel', 4, 'Citadel', 'Network Services and Security', '20%', '#39ff88'),
  locked('aicore', 5, 'AI Core', 'AI, and Network Operations and Management', '10%', '#ff6b2b'),
]

export const allLessons = districts.flatMap((d) => d.lessons)
