import { allLessons } from '.'
import { baseLabs } from './labs'
import { moreLabs } from './labs-more'
import { decisionLabs } from './labs-decision'
import type { DecisionLab, Lab } from '../game/types'

const order = (l: { requires: string }) => allLessons.findIndex((x) => x.id === l.requires)

/** Every network lab (topology + consoles), in the order their missions unlock them. */
export const labs: Lab[] = [...baseLabs, ...moreLabs].sort((a, b) => order(a) - order(b))

export { decisionLabs }

/** Network labs and decision labs together, for the list and the counter. */
export const labEntries: (Lab | DecisionLab)[] = [...labs, ...decisionLabs].sort((a, b) => order(a) - order(b))

export const isDecision = (l: Lab | DecisionLab): l is DecisionLab => 'kind' in l && l.kind === 'decision'
