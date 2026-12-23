import { localize, mapDistrict } from '../i18n/content'
import type { District } from '../game/types'
import { aicore } from './aicore'
import { citadel } from './citadel'
import { highway } from './highway'
import { market } from './market'
import { undercity } from './undercity'

// One district per domain of the CCNA 200-301 v2.0 exam topics.
export const districts: District[] = localize([undercity, market, highway, citadel, aicore], mapDistrict)

export const allLessons = districts.flatMap((d) => d.lessons)
