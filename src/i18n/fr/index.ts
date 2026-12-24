import type { Dict } from '..'
import ui from './ui.json'
import undercity from './undercity.json'
import market from './market.json'
import highway from './highway.json'
import citadel from './citadel.json'
import aicore from './aicore.json'
import codex from './codex.json'
import labs from './labs.json'
import incidents from './incidents.json'
import designs from './designs.json'

// Areas are spread from least to most specific to the interface: ui wins when a string is used twice.
const dict: Dict = { ...designs, ...incidents, ...labs, ...codex, ...aicore, ...citadel, ...highway, ...market, ...undercity, ...ui }
export default dict
