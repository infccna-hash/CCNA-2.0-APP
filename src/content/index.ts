import type { District } from '../game/types'
import { undercity } from './undercity'

// Districts follow the CCNA 200-301 v2.0 exam domains.
// Acts 2 to 5 are placeholders until their content is written.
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
  locked('market', 2, 'Market District', 'Switching and Network Access', '25%', '#ff2bd6'),
  locked('highway', 3, 'Highway Nexus', 'IP Routing', '20%', '#f5ff00'),
  locked('citadel', 4, 'Citadel', 'Network Services and Security', '20%', '#39ff88'),
  locked('aicore', 5, 'AI Core', 'AI, and Network Operations and Management', '10%', '#ff6b2b'),
]

export const allLessons = districts.flatMap((d) => d.lessons)
