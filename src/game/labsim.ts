import type { Lab, LabDevice } from './types'
import { norm } from './cli'
import { t } from '../i18n'

// A small Cisco IOS console for the troubleshooting labs. It models modes (exec, config, sub-modes),
// keyword shortening, interface name shortening, show commands and the one fix each lab needs.

const IFACES = ['gigabitethernet', 'fastethernet', 'tengigabitethernet', 'ethernet', 'serial', 'loopback', 'vlan', 'port-channel']

function fullIface(letters: string) {
  if (letters === 'te') return 'tengigabitethernet'
  if (letters === 'po') return 'port-channel'
  return IFACES.find((f) => f.startsWith(letters))
}

/** "int gi 0/1" -> "int gigabitethernet0/1"; "f0/5" -> "fastethernet0/5". */
export function canonIfaces(cmd: string): string {
  const t = norm(cmd).split(' ')
  const out: string[] = []
  for (let i = 0; i < t.length; i++) {
    const tok = t[i]
    const glued = tok.match(/^([a-z][a-z-]*)(\d+(?:\/\d+)*(?:\.\d+)?)$/)
    if (glued && fullIface(glued[1])) {
      out.push(fullIface(glued[1]) + glued[2])
      continue
    }
    const next = t[i + 1]
    if (/^[a-z][a-z-]*$/.test(tok) && next && /^\d+(\/\d+)+(\.\d+)?$/.test(next) && fullIface(tok)) {
      out.push(fullIface(tok) + next)
      i++
      continue
    }
    out.push(tok)
  }
  return out.join(' ')
}

/** IOS matching for the labs: keywords may be shortened, anything with a digit must be exact. */
export function labMatch(typed: string, accepted: string): boolean {
  const t = canonIfaces(typed).split(' ')
  const a = canonIfaces(accepted).split(' ')
  if (t.length !== a.length) return false
  return t.every((tok, i) => {
    if (/\d|:/.test(tok) || /\d|:/.test(a[i])) return tok === a[i]
    if (i === 0 && tok.length < 2 && tok !== a[i]) return false
    return a[i].startsWith(tok)
  })
}

export type Mode = 'exec' | 'config' | 'sub'
export interface ConsoleState {
  mode: Mode
  sub?: string // the command that opened the sub-mode, canonical form
}

const SUB_MODES: { cmd: RegExp; tag: string }[] = [
  { cmd: /^interface range .+$/, tag: 'config-if-range' },
  { cmd: /^interface \S+\.\d+$/, tag: 'config-subif' },
  { cmd: /^interface \S+$/, tag: 'config-if' },
  { cmd: /^ip access-list extended \S+$/, tag: 'config-ext-nacl' },
  { cmd: /^ip access-list standard \S+$/, tag: 'config-std-nacl' },
  { cmd: /^router ospf \d+$/, tag: 'config-router' },
  { cmd: /^line (vty|console) [\d ]+$/, tag: 'config-line' },
  { cmd: /^ip dhcp pool \S+$/, tag: 'dhcp-config' },
]

/** Expand shortened keywords of a sub-mode command, e.g. "int g0/1" -> "interface gigabitethernet0/1". */
function asSubMode(input: string): string | null {
  const range = norm(input).match(/^(int|inte|inter|interf|interfa|interfac|interface) (r|ra|ran|rang|range) (.+)$/)
  if (range) return `interface range ${canonIfaces(range[3].replace(/\s*-\s*/g, ' - '))}`
  const c = canonIfaces(input)
  const forms = ['interface', 'ip access-list extended', 'ip access-list standard', 'router ospf', 'ip dhcp pool']
  for (const kw of forms) {
    const words = kw.split(' ')
    const t = c.split(' ')
    if (t.length !== words.length + 1) continue
    if (words.every((w, i) => (i === 0 ? t[i].length >= 2 || t[i] === w : true) && w.startsWith(t[i]))) {
      return `${kw} ${t[words.length]}`
    }
  }
  const line = c.match(/^(li|lin|line) (vty|v|vt|con|console|c|co|cons|conso|consol) ([\d ]+)$/)
  if (line) return `line ${line[2].startsWith('v') ? 'vty' : 'console'} ${line[3]}`
  return null
}

export const isIos = (d: LabDevice) => d.kind === 'router' || d.kind === 'switch'

export function promptFor(d: LabDevice, st: ConsoleState) {
  if (!isIos(d)) return d.kind === 'pc' ? 'C:\\>' : `${d.name}$`
  if (st.mode === 'exec') return `${d.name}#`
  if (st.mode === 'config') return `${d.name}(config)#`
  const tag = SUB_MODES.find((m) => m.cmd.test(st.sub ?? ''))?.tag ?? 'config-if'
  return `${d.name}(${tag})#`
}

export interface FixState {
  progress: number // steps of lab.fix done
  fixed: boolean
}

export interface RunResult {
  out: { text: string; tone?: 'dim' | 'log' | 'err' | 'ok' }[]
  st: ConsoleState
  fix: FixState
}

/** Run one line typed into a device console. Pure: returns the output and the new state. */
export function runLine(lab: Lab, d: LabDevice, st: ConsoleState, fix: FixState, raw: string): RunResult {
  const input = raw.trim()
  const out: RunResult['out'] = []
  const shows = lab.consoles[d.id] ?? []
  const say = (text: string, tone?: RunResult['out'][number]['tone']) => out.push({ text, tone })
  if (!input) return { out, st, fix }

  // PCs and servers: no IOS, just a few commands typed in full.
  if (!isIos(d)) {
    const hit = shows.find((s) => norm(s.cmd) === norm(input))
    if (input === '?' || norm(input) === 'help') say(shows.map((s) => s.cmd).join('\n') || t('No commands here.'), 'dim')
    else if (hit) say(fix.fixed ? (hit.after ?? hit.before) : hit.before)
    else say(t("'{cmd}' is not available on this machine. Type ? for the list.", { cmd: input }), 'err')
    return { out, st, fix }
  }

  const showList = () =>
    say(
      [
        ...(st.mode === 'exec' ? shows.map((s) => s.cmd) : shows.map((s) => `do ${s.cmd}`)),
        st.mode === 'exec' ? 'configure terminal' : 'exit / end',
      ].join('\n'),
      'dim',
    )

  const runShow = (cmd: string) => {
    if (cmd === '?' || cmd === 'show ?' || cmd === 'sh ?') return showList(), true
    const hit = shows.find((s) => labMatch(cmd, s.cmd))
    if (hit) {
      say(fix.fixed ? (hit.after ?? hit.before) : hit.before)
      return true
    }
    if (/^(p|pi|pin|ping|tr|tra|trac|trace|tracer|tracero|tracerou|traceroute)\b/.test(norm(cmd))) {
      say(t('Use the TEST button above the console to run the end-to-end test.'), 'dim')
      return true
    }
    return false
  }

  const n = norm(input)

  if (st.mode === 'exec') {
    if (runShow(n)) return { out, st, fix }
    if (labMatch(n, 'configure terminal')) {
      say('Enter configuration commands, one per line.  End with CNTL/Z.', 'dim')
      return { out, st: { mode: 'config' }, fix }
    }
    if (labMatch(n, 'enable')) return { out, st, fix }
    if (/^(sh|sho|show)\b/.test(n)) say(t('% That show command is not part of this lab. Type ? for the list.'), 'err')
    else say(t('% Invalid input detected. Type ? for the commands in this lab.'), 'err')
    return { out, st, fix }
  }

  // Configuration modes
  if (n === '?') return showList(), { out, st, fix }
  if (labMatch(n, 'end')) return { out, st: { mode: 'exec' }, fix }
  if (labMatch(n, 'exit')) return { out, st: st.mode === 'sub' ? { mode: 'config' } : { mode: 'exec' }, fix }
  if (/^do\s/.test(n)) {
    if (!runShow(n.slice(3))) say(t('% That show command is not part of this lab.'), 'err')
    return { out, st, fix }
  }
  const sub = asSubMode(n)
  if (sub) return { out, st: { mode: 'sub', sub }, fix }

  const f = lab.fix
  const wantedCtx = f.context.length ? asSubMode(f.context[0]) : null
  const ctxOk = wantedCtx ? st.mode === 'sub' && st.sub === wantedCtx : st.mode === 'config'
  const rightDevice = d.id === f.device

  if (fix.fixed) {
    say(t('(Already fixed. Run the TEST to confirm.)'), 'dim')
    return { out, st, fix }
  }

  const trap = f.traps?.find((x) => x.match.some((m) => labMatch(n, m)))
  if (trap && rightDevice && ctxOk) {
    say(trap.out, 'err')
    return { out, st, fix }
  }

  const step = f.steps[fix.progress]
  if (step.some((a) => labMatch(n, a))) {
    if (!rightDevice) {
      say(t('% Right command, wrong device. Look again at where the packet dies.'), 'err')
      return { out, st, fix }
    }
    if (!ctxOk) {
      say(t('% Right command, wrong place. Check which interface or mode you are in.'), 'err')
      return { out, st, fix }
    }
    const progress = fix.progress + 1
    const done = progress >= f.steps.length
    for (const l of f.stepLogs?.[fix.progress] ?? []) say(l, 'log')
    if (done) for (const l of f.logs) say(l, 'log')
    return { out, st, fix: { progress, fixed: done } }
  }
  // A later step typed too early (e.g. "no shutdown" before "shutdown").
  if (f.steps.slice(fix.progress + 1).some((s) => s.some((a) => labMatch(n, a))) && rightDevice && ctxOk) {
    say(t('% Accepted, but nothing changed. Something has to happen first.'), 'err')
    return { out, st, fix }
  }
  say(t('% Not modeled in this lab: no change.'), 'dim')
  return { out, st, fix }
}
