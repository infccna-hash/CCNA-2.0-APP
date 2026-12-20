import { allLessons } from '.'
import { baseLabs } from './labs'
import { moreLabs } from './labs-more'
import type { Lab } from '../game/types'

const order = (l: Lab) => allLessons.findIndex((x) => x.id === l.requires)

/** Every lab, in the order their missions unlock them. */
export const labs: Lab[] = [...baseLabs, ...moreLabs].sort((a, b) => order(a) - order(b))
