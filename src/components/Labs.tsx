import { dirOf, isRtl, t, tn } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { allLessons, districts } from '../content'
import { isDecision, labEntries } from '../content/allLabs'
import { incidents } from '../content/incidents'
import { type ConsoleState, type FixState, isIos, promptFor, runLine } from '../game/labsim'
import type { DecisionLab, Lab, LabDevice } from '../game/types'
import { scramble } from './Challenges'
import { useGame } from '../game/store'
import { sfx } from '../game/sfx'
import { Byte, Story } from './Characters'
import { fx } from './Fx'
import { Shell } from './LessonPlayer'
import { fade, ink } from '../game/theme'

const colorOf = (districtId: string) => districts.find((d) => d.id === districtId)?.color ?? 'var(--color-cyan)'

export const labXp = (first: boolean, hints: number) => (first ? Math.max(10, 25 - hints * 5) : 5)

/** The list of troubleshooting labs, grouped by district. */
export function LabList({ onBack, onOpen, onIncidents }: { onBack: () => void; onOpen: (id: string) => void; onIncidents: () => void }) {
  const s = useGame()
  const done = labEntries.filter((l) => s.labs.includes(l.id)).length
  return (
    <Shell onExit={onBack} progress={done / labEntries.length} right={<span className="text-xs text-white/50">{done}/{labEntries.length}</span>}>
      <div className="mb-5 flex items-center gap-3">
        <span className="anim-bob">
          <Byte size={52} />
        </span>
        <div>
          <h1 className="glitch-text font-display text-2xl text-acid" data-text={t('FIELD LABS')} style={{ textShadow: '0 0 10px color-mix(in srgb, var(--color-acid) 60%, transparent)' }}>
            {t('FIELD LABS')}
          </h1>
          <p className="text-sm text-white/60">{t('Something in the city is broken. Find the fault from the consoles, fix it, prove it with a test.')}</p>
        </div>
      </div>
      <button onClick={onIncidents} className="chip mb-5 border-ember text-start">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-sm text-ember">⚠ {t('Blackout Runs')}</span>
          <span className="shrink-0 text-xs text-white/60">
            {t('{done}/{total} restored', { done: incidents.filter((i) => i.id in s.incidents).length, total: incidents.length })}
          </span>
        </div>
        <div className="mt-1 text-xs text-white/60">{t('Harder labs: 2 to 4 random faults at once, and a clock.')}</div>
      </button>
      <div className="grid gap-5 pb-10">
        {districts
          .filter((d) => labEntries.some((l) => l.district === d.id))
          .map((d) => (
            <section key={d.id}>
              <div className="mb-2 font-display text-xs tracking-[0.3em]" style={{ color: d.color }}>
                {t('ACT {n}', { n: d.act })} · {d.name.toUpperCase()}
              </div>
              <div className="grid gap-2">
                {labEntries
                  .filter((l) => l.district === d.id)
                  .map((l) => {
                    const open = !!s.completed[l.requires]
                    const cleared = s.labs.includes(l.id)
                    const req = allLessons.find((x) => x.id === l.requires)
                    return (
                      <button
                        key={l.id}
                        disabled={!open}
                        onClick={() => onOpen(l.id)}
                        className="chip text-start disabled:opacity-40"
                        style={{ borderColor: cleared ? d.color : undefined }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm" style={{ color: open ? d.color : undefined }}>
                            {open ? (isDecision(l) ? '◆' : '⌁') : '🔒'} {l.title}
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {isDecision(l) && <span className="rounded border border-white/20 px-1.5 text-[10px] tracking-widest text-white/60">{t('DECISION')}</span>}
                            {cleared && <span className="text-xs text-acid">✓ {isDecision(l) ? t('done') : t('fixed')}</span>}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-white/60">{open ? l.symptom : t('Clear the mission "{mission}" to unlock.', { mission: req?.title ?? '' })}</div>
                      </button>
                    )
                  })}
              </div>
            </section>
          ))}
      </div>
    </Shell>
  )
}

type Line = { text: string; tone?: 'dim' | 'log' | 'err' | 'ok' | 'cmd' }
interface Term {
  st: ConsoleState
  lines: Line[]
}

const HOP_MS = 420

/** One lab: briefing, then a live topology with consoles and a test button. */
export function LabPlayer({ lab, onExit, onWin }: { lab: Lab; onExit: () => void; onWin: (hints: number) => void }) {
  const [phase, setPhase] = useState<'brief' | 'play' | 'debrief'>('brief')
  const [fix, setFix] = useState<FixState>({ progress: 0, fixed: false })
  const firstIos = lab.devices.find(isIos) ?? lab.devices[0]
  const [sel, setSel] = useState(firstIos.id)
  const [terms, setTerms] = useState<Record<string, Term>>(() =>
    Object.fromEntries(lab.devices.map((d) => [d.id, { st: { mode: 'exec' }, lines: [] }])),
  )
  const [hints, setHints] = useState(0)
  const [test, setTest] = useState<{ hop: number; result?: 'ok' | 'fail' } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const color = colorOf(lab.district)
  const device = lab.devices.find((d) => d.id === sel)!

  if (phase === 'brief')
    return (
      <div className="mx-auto min-h-full max-w-lg">
        <Story panels={[...lab.briefing, { speaker: 'narrator', text: t('SYMPTOM: {symptom}', { symptom: lab.symptom }) }]} cta={t('Jack in')} onDone={() => setPhase('play')} />
      </div>
    )

  if (phase === 'debrief')
    return (
      <Shell onExit={onExit} progress={1}>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <span className="anim-hop">
            <Byte size={84} mood="happy" />
          </span>
          <h2 className="font-display text-2xl text-acid">{t('NETWORK RESTORED')}</h2>
          <p className="max-w-sm text-white/80">{lab.debrief}</p>
          <div dir="ltr" className="w-full rounded-xl border border-acid/40 bg-black p-3 text-left font-mono text-xs text-acid">
            <div className="mb-1 text-acid/50">{t('the fix, on {device}', { device: lab.devices.find((d) => d.id === lab.fix.device)?.name ?? '' })}</div>
            {['configure terminal', ...lab.fix.context, ...lab.fix.steps.map((s) => s[0])].map((c) => (
              <div key={c}>› {c}</div>
            ))}
          </div>
        </div>
        <button className="neon-btn bg-acid text-void" onClick={() => onWin(hints)}>
          {t('Claim XP')}
        </button>
      </Shell>
    )

  const send = (raw: string) => {
    const cur = terms[sel]
    const r = runLine(lab, device, cur.st, fix, raw)
    const echo: Line = { text: `${promptFor(device, cur.st)} ${raw}`, tone: 'cmd' }
    setTerms({ ...terms, [sel]: { st: r.st, lines: [...cur.lines, echo, ...r.out].slice(-200) } })
    if (r.fix.progress > fix.progress) {
      sfx.play(r.fix.fixed ? 'combo' : 'correct')
      if (r.fix.fixed) fx.buzz(30)
    } else if (r.out.some((o) => o.tone === 'err')) sfx.play('wrong')
    setFix(r.fix)
  }

  const runTest = () => {
    if (test && !test.result) return
    clearTimeout(timer.current)
    sfx.play('zap')
    const last = fix.fixed ? lab.trip.length - 1 : lab.breakAt
    const step = (hop: number) => {
      if (hop >= last) {
        const ok = fix.fixed
        setTest({ hop, result: ok ? 'ok' : 'fail' })
        if (ok) {
          sfx.play('win')
          fx.confetti()
          fx.buzz([20, 40, 20])
          timer.current = window.setTimeout(() => setPhase('debrief'), 1400)
        } else {
          sfx.play('wrong')
          fx.buzz(60)
          fx.shake()
        }
        return
      }
      setTest({ hop })
      timer.current = window.setTimeout(() => step(hop + 1), HOP_MS)
    }
    step(0)
  }

  const testing = !!test && !test.result
  return (
    <Shell onExit={onExit} progress={fix.fixed ? 0.9 : 0.15 + 0.5 * (fix.progress / lab.fix.steps.length)}>
      <h2 className="mb-1 font-display text-lg" style={{ color }}>
        ⌁ {lab.title}
      </h2>
      <p className="mb-2 text-sm text-white/70">{lab.symptom}</p>
      <div className="mb-1 text-[11px] text-white/40">{t('Tap a device to open its console.')}</div>
      <Topology lab={lab} sel={sel} onSelect={(id) => (sfx.play('tap'), setSel(id))} test={test} color={color} />
      <div className="my-2 flex items-center gap-2">
        <button className="neon-btn flex-1 bg-acid py-2 text-sm text-void" disabled={testing} onClick={runTest}>
          ▶ {t('Test: {cmd}', { cmd: lab.pingCmd.replace(/^\S*[#>$] /, '') })}
        </button>
        <button
          className="neon-btn border-2 border-volt bg-transparent px-3 py-2 text-sm text-volt"
          disabled={hints >= 3}
          onClick={() => {
            sfx.play('tap')
            setHints((h) => h + 1)
          }}
        >
          {t('Hint {n}/3', { n: hints })}
        </button>
      </div>
      {hints > 0 && (
        <div className="anim-rise mb-2 flex items-start gap-2 rounded-xl border border-volt/40 bg-volt/5 p-2 text-sm">
          <Byte size={34} />
          <div className="grid gap-1">
            {lab.hints.slice(0, hints).map((h, i) => (
              <p key={i} className={i === hints - 1 ? 'text-white/90' : 'text-white/45'}>
                {h}
              </p>
            ))}
          </div>
        </div>
      )}
      {test?.result === 'fail' && (
        <pre dir="ltr" className="anim-rise mb-2 whitespace-pre-wrap rounded-lg border border-ember/50 bg-ember-deep p-2 font-mono text-xs text-ember">
          {lab.pingCmd}
          {'\n'}
          {lab.failText}
        </pre>
      )}
      {test?.result === 'ok' && (
        <div className="anim-pop mb-2 rounded-lg border border-acid/60 bg-acid/10 p-2 text-center font-display text-sm text-acid">✓ {t('TEST PASSED')}</div>
      )}
      <Console lab={lab} device={device} term={terms[sel]} onSend={send} />
    </Shell>
  )
}

// ---------- Topology ----------
function Topology({
  lab,
  sel,
  onSelect,
  test,
  color,
}: {
  lab: Lab
  sel: string
  onSelect: (id: string) => void
  test: { hop: number; result?: 'ok' | 'fail' } | null
  color: string
}) {
  const pos = (id: string) => lab.devices.find((d) => d.id === id)!
  const at = test ? pos(lab.trip[Math.min(test.hop, lab.trip.length - 1)]) : null
  const dead = test?.result === 'fail' ? pos(lab.trip[lab.breakAt]) : null
  // Crop the box to the devices, so a straight-line lab does not waste half the screen.
  const top = Math.min(...lab.devices.map((d) => d.y)) - 11
  const h = Math.max(...lab.devices.map((d) => d.y)) + 13 - top
  return (
    <svg viewBox={`0 ${top} 100 ${h}`} className="w-full rounded-xl border-2 border-edge bg-black/50" role="group" aria-label={t('Network topology')}>
      <defs>
        <pattern id="lab-grid" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M5 0H0V5" fill="none" stroke={ink(3)} strokeWidth="0.3" />
        </pattern>
      </defs>
      <rect y={top} width="100" height={h} fill="url(#lab-grid)" />
      {lab.links.map((l) => {
        const a = pos(l.a)
        const b = pos(l.b)
        const lerp = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - 2.2 })
        return (
          <g key={l.a + l.b}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeOpacity="0.45" strokeWidth="0.7" />
            {l.la && (
              <text {...lerp(0.28)} fontSize="2.3" fill={ink(53)} textAnchor="middle" fontFamily="monospace">
                {l.la}
              </text>
            )}
            {l.lb && (
              <text {...lerp(0.72)} fontSize="2.3" fill={ink(53)} textAnchor="middle" fontFamily="monospace">
                {l.lb}
              </text>
            )}
          </g>
        )
      })}
      {lab.devices.map((d) => (
        <DeviceIcon key={d.id} d={d} selected={d.id === sel} color={color} hasConsole={!!lab.consoles[d.id]} onSelect={onSelect} />
      ))}
      {dead && (
        <g transform={`translate(${dead.x} ${dead.y - 7})`}>
          <g className="anim-pop">
            <circle r="2.8" fill="var(--color-ember)" />
            <path d="M-1.2 -1.2L1.2 1.2M1.2 -1.2L-1.2 1.2" stroke="#000" strokeWidth="0.7" />
          </g>
        </g>
      )}
      {at && !dead && (
        <circle
          r="1.6"
          fill="var(--color-white)"
          style={{
            transform: `translate(${at.x}px, ${at.y}px)`,
            transition: `transform ${HOP_MS}ms linear`,
            filter: `drop-shadow(0 0 1.5px ${test?.result === 'ok' ? 'var(--color-acid)' : color})`,
          }}
        />
      )}
    </svg>
  )
}

function DeviceIcon({
  d,
  selected,
  color,
  hasConsole,
  onSelect,
}: {
  d: LabDevice
  selected: boolean
  color: string
  hasConsole: boolean
  onSelect: (id: string) => void
}) {
  const stroke = selected ? 'var(--color-white)' : color
  const shape = <DeviceShape kind={d.kind} stroke={stroke} />
  return (
    <g
      transform={`translate(${d.x} ${d.y})`}
      onClick={() => hasConsole && onSelect(d.id)}
      onKeyDown={(e) => hasConsole && (e.key === 'Enter' || e.key === ' ') && onSelect(d.id)}
      role={hasConsole ? 'button' : undefined}
      tabIndex={hasConsole ? 0 : undefined}
      aria-label={hasConsole ? t('Open {device} console', { device: d.name }) : d.name}
      style={{ cursor: hasConsole ? 'pointer' : 'default', opacity: hasConsole ? 1 : 0.75 }}
    >
      {selected && <circle r="6.5" fill="none" stroke={color} strokeWidth="0.4" className="lab-ring" />}
      <g style={{ filter: selected ? `drop-shadow(0 0 1.2px ${color})` : undefined }}>{shape}</g>
      <text y="8.2" fontSize="2.8" fill={selected ? 'var(--color-white)' : ink(73)} textAnchor="middle" fontFamily="Orbitron, sans-serif">
        {d.name}
      </text>
      {d.ip && (
        <text y="10.8" fontSize="2" fill={ink(40)} textAnchor="middle" fontFamily="monospace">
          {d.ip}
        </text>
      )}
    </g>
  )
}

/** The drawing for one device kind, centred on 0,0 (about 10 units wide). */
export function DeviceShape({ kind, stroke }: { kind: LabDevice['kind']; stroke: string }) {
  switch (kind) {
    case 'router':
      return (
        <>
          <circle r="4.2" fill="var(--color-device)" stroke={stroke} strokeWidth="0.7" />
          <path d="M-2.4 0H2.4M0 -2.4V2.4M1.4 -1L2.4 0L1.4 1M-1.4 -1L-2.4 0L-1.4 1" stroke={stroke} strokeWidth="0.5" fill="none" />
        </>
      )
    case 'switch':
      return (
        <>
          <rect x="-5" y="-3" width="10" height="6" rx="1" fill="var(--color-device)" stroke={stroke} strokeWidth="0.7" />
          <path d="M-3 -1H3M1.8 -2L3 -1L1.8 0M3 1H-3M-1.8 0L-3 1L-1.8 2" stroke={stroke} strokeWidth="0.45" fill="none" />
        </>
      )
    case 'pc':
      return (
        <>
          <rect x="-4" y="-3.4" width="8" height="5.4" rx="0.6" fill="var(--color-device)" stroke={stroke} strokeWidth="0.7" />
          <path d="M-2 3.4H2M0 2V3.4" stroke={stroke} strokeWidth="0.6" />
        </>
      )
    case 'server':
      return (
        <>
          <rect x="-3" y="-4.4" width="6" height="8.8" rx="0.6" fill="var(--color-device)" stroke={stroke} strokeWidth="0.7" />
          <path d="M-1.8 -2H1.8M-1.8 0H1.8M-1.8 2H1.8" stroke={stroke} strokeWidth="0.45" />
        </>
      )
    default:
      return <path d="M-5 2.5a2.6 2.6 0 0 1 .5-5a3.5 3.5 0 0 1 6.5-.6a2.8 2.8 0 0 1 3 5.6z" fill="var(--color-device)" stroke={stroke} strokeWidth="0.7" />
  }
}

// ---------- Console ----------
const TONE: Record<string, string> = {
  dim: 'text-acid/50',
  log: 'text-volt',
  err: 'text-ember',
  ok: 'text-acid',
  cmd: 'text-white',
}

function Console({ lab, device, term, onSend }: { lab: Lab; device: LabDevice; term: Term; onSend: (raw: string) => void }) {
  const [val, setVal] = useState('')
  const [hist, setHist] = useState<string[]>([])
  const [hi, setHi] = useState(-1)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight })
  }, [term.lines.length, device.id])
  const chips = (lab.consoles[device.id] ?? []).map((s) => (term.st.mode === 'exec' || !isIos(device) ? s.cmd : `do ${s.cmd}`))
  return (
    <div dir="ltr" className="rounded-xl border-2 border-acid/40 bg-black font-mono text-[12px] text-acid shadow-[0_0_24px_var(--glow-acid)]">
      <div className="flex items-center justify-between border-b border-acid/20 px-3 py-1.5 text-[11px] text-acid/50">
        <span>{device.name} · {isIos(device) ? t('console') : device.kind === 'pc' ? 'Command Prompt' : 'shell'}</span>
        <span>{t('type ? for help')}</span>
      </div>
      <div ref={box} className="h-56 overflow-y-auto px-3 py-2" onClick={() => input.current?.focus()}>
        {term.lines.length === 0 && (
          <div dir={isRtl() ? 'rtl' : 'ltr'} className="text-acid/40">
            {lab.consoles[device.id] ? t('Connected to {device}. Start with a show command.', { device: device.name }) : t('No console access to {device}.', { device: device.name })}
          </div>
        )}
        {term.lines.map((l, i) => (
          <pre key={i} dir={dirOf(l.text)} className={`whitespace-pre-wrap break-words ${TONE[l.tone ?? ''] ?? ''}`}>
            {l.text}
          </pre>
        ))}
      </div>
      <form
        className="flex items-center gap-2 border-t border-acid/20 px-3 py-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!val.trim() || !lab.consoles[device.id]) return
          onSend(val)
          setHist((h) => [...h, val])
          setHi(-1)
          setVal('')
        }}
      >
        <span className="shrink-0 text-acid/70">{promptFor(device, term.st)}</span>
        <input
          ref={input}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && hist.length) {
              e.preventDefault()
              const n = hi < 0 ? hist.length - 1 : Math.max(0, hi - 1)
              setHi(n)
              setVal(hist[n])
            } else if (e.key === 'ArrowDown' && hi >= 0) {
              e.preventDefault()
              const n = hi + 1
              if (n >= hist.length) {
                setHi(-1)
                setVal('')
              } else {
                setHi(n)
                setVal(hist[n])
              }
            }
          }}
          aria-label={t('{device} command', { device: device.name })}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-white outline-none"
        />
        <button className="shrink-0 rounded bg-acid px-2 py-0.5 text-void" disabled={!val.trim()}>
          ⏎
        </button>
      </form>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-acid/20 px-3 py-2">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              className="rounded border border-acid/30 px-1.5 py-0.5 text-[11px] text-acid/80 hover:bg-acid/10"
              onClick={() => {
                setVal(c)
                input.current?.focus()
              }}
            >
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- Decision labs ----------
/** A verdict lab: a proposal in a terminal box, four choices, and why each one is right or bites. */
export function DecisionPlayer({ lab, onExit, onWin }: { lab: DecisionLab; onExit: () => void; onWin: (mistakes: number) => void }) {
  const [phase, setPhase] = useState<'brief' | 'play' | 'debrief'>('brief')
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number[]>([])
  const [mistakes, setMistakes] = useState(0)
  const sc = lab.scenarios[i]
  const order = useMemo(() => scramble(sc.options.map((_, k) => k)), [sc])
  const color = colorOf(lab.district)
  const solved = picked.some((k) => sc.options[k].ok)
  const last = picked[picked.length - 1]

  if (phase === 'brief')
    return (
      <div className="mx-auto min-h-full max-w-lg">
        <Story panels={[...lab.briefing, { speaker: 'narrator', text: lab.symptom }]} cta={t('Start')} onDone={() => setPhase('play')} />
      </div>
    )

  if (phase === 'debrief')
    return (
      <Shell onExit={onExit} progress={1}>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <span className="anim-hop">
            <Byte size={84} mood="happy" />
          </span>
          <h2 className="font-display text-2xl" style={{ color }}>
            {t('JUDGEMENT SOUND')}
          </h2>
          <p className="max-w-sm text-white/80">{lab.debrief}</p>
          <p className="text-sm text-white/50">
            {mistakes === 0 ? t('No wrong calls. Flawless.') : tn(mistakes, '{n} wrong call on the way.', '{n} wrong calls on the way.')}
          </p>
        </div>
        <button className="neon-btn text-void" style={{ background: color }} onClick={() => onWin(mistakes)}>
          {t('Claim XP')}
        </button>
      </Shell>
    )

  return (
    <Shell onExit={onExit} progress={(i + (solved ? 1 : 0)) / lab.scenarios.length} right={<span className="text-xs text-white/50">{i + 1}/{lab.scenarios.length}</span>}>
      <div className="mb-1 text-[11px] tracking-[0.3em] text-white/40">◆ {t('DECISION')} · {lab.title.toUpperCase()}</div>
      <h2 className="mb-3 font-display text-lg" style={{ color }}>
        {sc.title}
      </h2>
      <pre
        key={i}
        dir={dirOf(sc.box)}
        className="anim-rise mb-3 whitespace-pre-wrap break-words rounded-xl border-2 bg-black p-3 font-mono text-[12px]"
        style={{ borderColor: fade(color, 53), color, boxShadow: `0 0 20px ${fade(color, 13)}` }}
      >
        {sc.box}
      </pre>
      <p className="mb-3 text-white/85">{sc.question}</p>
      <div className="grid gap-2">
        {order.map((k) => {
          const o = sc.options[k]
          const was = picked.includes(k)
          const state = was ? (o.ok ? 'good' : 'bad') : ''
          return (
            <button
              key={k}
              disabled={solved || was}
              className={`chip text-start text-sm ${state}`}
              onClick={() => {
                setPicked((p) => [...p, k])
                if (o.ok) {
                  sfx.play('correct')
                  fx.buzz(20)
                } else {
                  sfx.play('wrong')
                  fx.buzz(60)
                  setMistakes((m) => m + 1)
                }
              }}
            >
              {o.text}
            </button>
          )
        })}
      </div>
      {last !== undefined && (
        <div
          key={last}
          className={`anim-rise mt-3 flex items-start gap-2 rounded-xl border p-3 text-sm ${
            sc.options[last].ok ? 'border-acid/50 bg-acid/10' : 'border-ember/50 bg-ember-deep'
          }`}
        >
          <Byte size={34} mood={sc.options[last].ok ? 'happy' : 'sad'} />
          <p className={sc.options[last].ok ? 'text-acid' : 'text-ember'}>{sc.options[last].why}</p>
        </div>
      )}
      <div className="flex-1" />
      {solved && (
        <button
          className="neon-btn mt-4 text-void"
          style={{ background: color }}
          onClick={() => {
            sfx.play('tap')
            if (i + 1 >= lab.scenarios.length) {
              sfx.play('win')
              fx.confetti()
              setPhase('debrief')
            } else {
              setI(i + 1)
              setPicked([])
            }
          }}
        >
          {i + 1 >= lab.scenarios.length ? t('Finish') : t('Next')}
        </button>
      )}
    </Shell>
  )
}
