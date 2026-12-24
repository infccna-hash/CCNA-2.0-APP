import { useEffect, useMemo, useRef, useState } from 'react'
import { allLessons, districts } from '../content'
import { designs } from '../content/designs'
import { NODE_NAME } from '../game/cabling'
import {
  CABLE_PRICE,
  DESIGN_MAX,
  type DesignMission,
  type Finding,
  type Group,
  LEAN_TESTS,
  LINE_PRICE,
  PRICE,
  type Report,
  addressPlan,
  cost,
  isFixed,
  linkFixed,
  loadDraft,
  place,
  saveDraft,
  spotFor,
  starsFor,
  startNet,
  stressTest,
  type as typeLine,
  weakPoints,
} from '../game/design'
import { promptOf } from '../game/sandbox/cli'
import { type Kind, type Sandbox as Net, ipStr, maskLen, netOf, prettyIf } from '../game/sandbox/model'
import { connect, moveDevice, removeDevice, removeLink } from '../game/sandbox/ops'
import { sfx } from '../game/sfx'
import { useGame } from '../game/store'
import { dirOf, t, tn } from '../i18n'
import { Byte } from './Characters'
import { fx } from './Fx'
import { Shell } from './LessonPlayer'
import { Canvas, type Dead, HOP_MS, SbConsole, type Term, type Tool } from './Sandbox'

// Design missions: read what a client needs, design and build it, then watch the stress test try to break it.

const colorOf = (districtId: string) => districts.find((d) => d.id === districtId)?.color ?? 'var(--color-cyan)'
const EXEC: Term = { mode: { m: 'exec' }, lines: [] }

function Stars({ n }: { n: number }) {
  return (
    <span dir="ltr" role="img" aria-label={t('{n} of 3 stars', { n })} className="text-volt">
      {'★'.repeat(n)}
      <span className="text-white/30">{'☆'.repeat(3 - n)}</span>
    </span>
  )
}

export function DesignList({ onBack, onOpen }: { onBack: () => void; onOpen: (id: string) => void }) {
  const s = useGame()
  const done = designs.filter((m) => m.id in s.designs).length
  return (
    <Shell
      onExit={onBack}
      progress={done / designs.length}
      right={
        <span className="text-xs text-white/50">
          {done}/{designs.length}
        </span>
      }
    >
      <div className="mb-5">
        <h1 className="glitch-text font-display text-2xl text-volt" data-text={t('DESIGN MISSIONS')}>
          {t('DESIGN MISSIONS')}
        </h1>
        <p className="mt-1 text-sm text-white/60">
          {t('A client, a budget and a growth plan. You choose the topology and the addresses. Then the game adds users and cuts cables. Any design that holds wins.')}
        </p>
      </div>
      <div className="grid gap-2 pb-10">
        {designs.map((m) => {
          const open = !!s.completed[m.requires]
          const best = s.designs[m.id]
          const color = colorOf(m.district)
          return (
            <button
              key={m.id}
              disabled={!open}
              onClick={() => onOpen(m.id)}
              className="chip text-start disabled:opacity-40"
              style={{ borderColor: best ? color : undefined }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm" style={{ color: open ? color : undefined }}>
                  {open ? '✎' : '🔒'} {m.title}
                </span>
                <span className="shrink-0 text-[11px] text-white/60">{best ? <Stars n={best.stars} /> : t('{n} credits', { n: m.budget })}</span>
              </div>
              <div className="mt-1 text-xs text-white/60">
                {open ? m.brief : t('Clear the mission "{mission}" to unlock.', { mission: allLessons.find((l) => l.id === m.requires)?.title ?? '' })}
              </div>
              {best ? (
                <div className="mt-1 text-xs text-acid">✓ {t('holds · cheapest design {n} credits', { n: best.cost })}</div>
              ) : (
                open && loadDraft(m) && <div className="mt-1 text-xs text-volt">{t('design in progress')}</div>
              )}
            </button>
          )
        })}
      </div>
    </Shell>
  )
}

const GROUP: Record<Group, string> = {
  cost: t('BUDGET'),
  plan: t('ADDRESS PLAN AND LAYOUT'),
  day: t('DAY ONE'),
  growth: t('GROWTH'),
  failure: t('FAILURES'),
}
const GROUPS = Object.keys(GROUP) as Group[]
const stepMs = (f: Finding) => (f.group === 'failure' ? 900 : f.group === 'growth' ? 600 : 260)

/** Where a failed cable or device was, for the canvas. */
function deadSpot(sb: Net, f?: Finding): Dead | undefined {
  if (!f?.dead) return
  const at = (id: string) => sb.devices.find((d) => d.id === id)!
  return 'kill' in f.dead ? [at(f.dead.kill)] : [at(f.dead.cut.a.dev), at(f.dead.cut.b.dev)]
}

export function DesignPlayer({
  m,
  onExit,
  onWin,
}: {
  m: DesignMission
  onExit: () => void
  onWin: (r: { stars: number; cost: number; hints: number }) => void
}) {
  const [draft] = useState(() => loadDraft(m))
  const [phase, setPhase] = useState<'brief' | 'build' | 'test' | 'won'>(draft ? 'build' : 'brief')
  const [sb, setSb] = useState<Net>(() => draft?.sb ?? startNet(m))
  const [tests, setTests] = useState(draft?.tests ?? 0)
  const [hints, setHints] = useState(draft?.hints ?? 0)
  const [held, setHeld] = useState(draft?.held)
  const [sel, setSel] = useState(m.segments[0].members[0])
  const [tool, setTool] = useState<Tool>('move')
  const [cableFrom, setCableFrom] = useState<string | null>(null)
  const [terms, setTerms] = useState<Record<string, Term>>({})
  const [note, setNote] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null)
  const [anim, setAnim] = useState<{ path: string[]; ok: boolean; i: number } | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [shown, setShown] = useState(0) // findings revealed so far while the test runs
  const [replay, setReplay] = useState<Finding | null>(null) // a failed check being looked at
  const [stale, setStale] = useState(false) // changed since the last test
  const [confirmReset, setConfirmReset] = useState(false)
  const claimed = useRef(false)
  const top = useRef<HTMLDivElement>(null)
  const color = colorOf(m.district)
  const spent = cost(m, sb)

  useEffect(() => {
    if (phase !== 'brief' && !claimed.current) saveDraft(m.id, { sb, tests, hints, held })
  }, [m.id, phase, sb, tests, hints, held])

  useEffect(() => {
    if (!anim) return
    const more = anim.i < anim.path.length - 1
    const timer = window.setTimeout(() => setAnim(more ? { ...anim, i: anim.i + 1 } : null), more ? HOP_MS : 700)
    return () => clearTimeout(timer)
  }, [anim])

  useEffect(() => {
    if (!note) return
    const timer = window.setTimeout(() => setNote(null), 3200)
    return () => clearTimeout(timer)
  }, [note])

  // The stress test plays its checks one by one.
  useEffect(() => {
    if (phase !== 'test' || !report) return
    if (shown < report.findings.length) {
      const f = report.findings[shown]
      const timer = window.setTimeout(() => {
        if (f.group === 'failure') sfx.play(f.ok ? 'tap' : 'wrong')
        setShown(shown + 1)
      }, stepMs(f))
      return () => clearTimeout(timer)
    }
    const timer = window.setTimeout(() => {
      if (report.ok) {
        sfx.play('win')
        fx.confetti()
        fx.buzz([20, 40, 20])
        setHeld((h) => h ?? tests)
        setPhase('won')
      } else {
        sfx.play('ko')
        fx.shake()
        setPhase('build')
      }
    }, 600)
    return () => clearTimeout(timer)
  }, [phase, report, shown, tests])

  function change(next: Net) {
    setSb(next)
    setReplay(null)
    if (report) setStale(true)
  }

  if (phase === 'brief')
    return (
      <Shell onExit={onExit}>
        <div className="flex flex-1 flex-col justify-center gap-4">
          <div className="text-center">
            <div className="text-xs tracking-[0.3em] text-volt">{t('DESIGN MISSION')}</div>
            <h1 className="mt-1 font-display text-3xl" style={{ color }}>
              {m.title}
            </h1>
          </div>
          <p className="leading-relaxed text-white/80">{m.brief}</p>
          <Brief m={m} open />
          <p className="text-center text-xs text-white/60">
            {t('Before you place anything, take paper: write the subnets, draw the cables, then cut each one in your head. There is no clock.')}
          </p>
        </div>
        <button
          className="neon-btn mt-4 bg-volt text-void"
          onClick={() => {
            sfx.play('zap')
            setPhase('build')
          }}
        >
          {t('Start designing')}
        </button>
      </Shell>
    )

  if (phase === 'won')
    return (
      <Won
        m={m}
        sb={sb}
        spent={spent}
        tests={held ?? tests}
        onExit={onExit}
        onImprove={() => setPhase('build')}
        onClaim={() => {
          claimed.current = true
          saveDraft(m.id)
          onWin({ stars: starsFor(m, spent, held ?? tests), cost: spent, hints })
        }}
      />
    )

  const testing = phase === 'test'
  const now = testing ? report?.findings[Math.min(shown, report.findings.length - 1)] : replay
  const view = now?.sb ?? sb
  const device = sb.devices.find((d) => d.id === sel)
  const term = terms[sel] ?? EXEC
  const nameOf = (id: string) => sb.devices.find((d) => d.id === id)?.name ?? ''

  const add = (kind: Kind) => {
    const at = spotFor(sb, kind)
    const r = place(sb, kind, at.x, at.y)
    if (!r.id) return setNote({ text: t('This canvas holds {n} devices at most.', { n: DESIGN_MAX }), tone: 'err' })
    sfx.play('tap')
    change(r.sb)
    setSel(r.id)
  }

  const tap = (id: string) => {
    if (replay || testing) return
    if (tool === 'delete') {
      if (isFixed(m, id)) {
        sfx.play('wrong')
        return setNote({ text: t('{device} is part of the job. It stays.', { device: nameOf(id) }), tone: 'err' })
      }
      sfx.play('hit')
      setNote({ text: t('{device} removed.', { device: nameOf(id) }), tone: 'ok' })
      setTerms(({ [id]: _, ...rest }) => rest)
      if (sel === id) setSel(m.segments[0].members[0])
      return change(removeDevice(sb, id))
    }
    if (tool === 'cable') {
      if (!cableFrom) {
        sfx.play('tap')
        return setCableFrom(id)
      }
      const r = connect(sb, cableFrom, id)
      setCableFrom(null)
      if (r.error) {
        sfx.play('wrong')
        return setNote({ text: r.error, tone: 'err' })
      }
      sfx.play('zap')
      const l = r.sb.links[r.sb.links.length - 1]
      setNote({
        text: t('Cabled {a} to {b}.', { a: `${nameOf(l.a.dev)} ${prettyIf(l.a.port, true)}`, b: `${nameOf(l.b.dev)} ${prettyIf(l.b.port, true)}` }),
        tone: 'ok',
      })
      return change(r.sb)
    }
    sfx.play('tap')
    setSel(id)
  }

  const send = (raw: string) => {
    if (!device) return
    const r = typeLine(m, sb, sel, term.mode, raw)
    const echo = { text: `${promptOf(device, term.mode)} ${raw}`, tone: 'cmd' as const }
    setTerms({ ...terms, [sel]: { mode: r.mode, lines: [...term.lines, echo, ...r.out].slice(-300) } })
    if (r.sb !== sb && JSON.stringify(r.sb) !== JSON.stringify(sb)) change(r.sb)
    if (r.anim && r.anim.path.length > 1) {
      setReplay(null)
      setAnim({ ...r.anim, i: 0 })
    }
    if (r.out.some((o) => o.tone === 'err')) sfx.play('wrong')
  }

  const startTest = () => {
    sfx.play('zap')
    setReport(stressTest(m, sb))
    setTests(tests + 1)
    setShown(0)
    setStale(false)
    setReplay(null)
    setAnim(null)
    setCableFrom(null)
    setTool('move')
    setPhase('test')
    top.current?.scrollIntoView({ block: 'start' })
  }

  const inspect = (f: Finding) => {
    sfx.play('tap')
    setReplay(f)
    setAnim(f.path && f.path.length > 1 ? { path: f.path, ok: false, i: 0 } : null)
    top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  return (
    <Shell
      onExit={onExit}
      progress={testing && report ? shown / report.findings.length : Math.min(1, spent / m.budget)}
      right={
        <span className={`text-xs tabular-nums ${spent > m.budget ? 'text-ember' : 'text-volt'}`}>
          <bdi dir="ltr">
            {spent}/{m.budget}
          </bdi>{' '}
          {t('cr')}
        </span>
      }
    >
      <div ref={top} className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg" style={{ color }}>
          ✎ {m.title}
        </h2>
        <span className="text-xs text-white/60">{tn(tests, '{n} stress test', '{n} stress tests')}</span>
      </div>
      {!testing && <Brief m={m} />}

      {testing ? (
        <div className="mb-1 flex min-h-8 items-center justify-between gap-2 text-sm">
          <span className="text-volt">
            {now && GROUP[now.group]} · {now?.label}
          </span>
          <button className="shrink-0 text-xs text-white/60 underline" onClick={() => setShown(report!.findings.length)}>
            {t('Skip')}
          </button>
        </div>
      ) : replay ? (
        <div className="mb-1 flex min-h-8 items-center justify-between gap-2 text-sm">
          <span className="text-ember">{replay.label}</span>
          <button
            className="shrink-0 text-xs text-cyan underline"
            onClick={() => {
              setReplay(null)
              setAnim(null)
            }}
          >
            {t('Back to my design')}
          </button>
        </div>
      ) : (
        <Toolbar
          tool={tool}
          onAdd={add}
          onTool={(x) => {
            sfx.play('tap')
            setTool(x)
            setCableFrom(null)
          }}
        />
      )}

      <Canvas
        sb={view}
        sel={testing || replay ? null : sel}
        tool={testing || replay ? 'move' : tool}
        cableFrom={cableFrom}
        anim={anim}
        dead={deadSpot(sb, now ?? undefined)}
        onTap={tap}
        onMove={(id, x, y) => !testing && !replay && setSb((s) => moveDevice(s, id, x, y))}
        onCut={(i) => {
          if (linkFixed(m, sb.links[i])) return setNote({ text: t('That cable belongs to the provider.'), tone: 'err' })
          sfx.play('hit')
          change(removeLink(sb, i))
          setNote({ text: t('Cable removed.'), tone: 'ok' })
        }}
      />

      {testing ? (
        <Findings findings={report!.findings.slice(0, shown)} />
      ) : (
        <>
          <div className="my-1 min-h-5 text-[11px]">
            <span className={note ? (note.tone === 'ok' ? 'text-acid' : 'text-ember') : 'text-white/50'}>
              {note?.text ??
                (replay
                  ? replay.detail
                  : tool === 'cable'
                    ? cableFrom
                      ? t('Now tap the device to cable {device} to.', { device: nameOf(cableFrom) })
                      : t('Tap the first device of the cable.')
                    : tool === 'delete'
                      ? t('Tap a device or a cable to remove it.')
                      : t('Tap a device to open its console. Drag to move it.'))}
            </span>
          </div>
          <div className="mb-2 flex items-center gap-2">
            <button className="neon-btn flex-1 bg-volt py-2 text-sm text-void" onClick={startTest}>
              ϟ {t('Stress test')}
            </button>
            <button
              className="neon-btn border-2 border-volt bg-transparent px-3 py-2 text-sm text-volt"
              disabled={hints >= 3}
              onClick={() => {
                sfx.play('tap')
                setHints(hints + 1)
              }}
            >
              {t('Hint {n}/3', { n: hints })}
            </button>
          </div>
          {hints > 0 && (
            <div className="anim-rise mb-2 flex items-start gap-2 rounded-xl border border-volt/40 bg-volt/5 p-2 text-sm">
              <Byte size={34} />
              <div className="grid gap-1">
                {m.hints.slice(0, hints).map((h) => (
                  <p key={h} className="text-white/85">
                    {h}
                  </p>
                ))}
              </div>
            </div>
          )}
          {report && !report.ok && (
            <section className={`mb-2 rounded-xl border-2 border-ember/50 bg-ember/5 p-3 ${stale ? 'opacity-60' : ''}`}>
              <h3 className="font-display text-xs tracking-widest text-ember">{t('IT DID NOT HOLD')}</h3>
              {stale && <p className="mt-1 text-[11px] text-white/60">{t('Changed since the last test. Run it again.')}</p>}
              <Findings findings={report.findings.filter((f) => !f.ok)} onInspect={stale ? undefined : inspect} />
              <p className="mt-2 text-xs text-acid">✓ {tn(report.findings.filter((f) => f.ok).length, '{n} other check passed', '{n} other checks passed')}</p>
              {report.stopped && <p className="mt-2 text-xs text-white/60">{t('Growth and failures are tested once day one works.')}</p>}
            </section>
          )}
          {device && <SbConsole key={sel} device={device} term={term} onSend={send} lab={m.devices.some((d) => d.locked && d.name === sel) || !!device.ifaces.fastethernet0?.ip} />}
          <button
            className={`mt-2 mb-8 self-end text-[11px] ${confirmReset ? 'text-ember' : 'text-white/50'}`}
            onBlur={() => setConfirmReset(false)}
            onClick={() => {
              if (!confirmReset) return setConfirmReset(true)
              change(startNet(m))
              setTerms({})
              setReport(null)
              setStale(false)
              setSel(m.segments[0].members[0])
              setConfirmReset(false)
            }}
          >
            {confirmReset ? t('Tap again to clear everything') : t('Clear canvas')}
          </button>
        </>
      )}
    </Shell>
  )
}

function Toolbar({ tool, onAdd, onTool }: { tool: Tool; onAdd: (k: Kind) => void; onTool: (x: Tool) => void }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5">
      {(['router', 'switch'] as Kind[]).map((k) => (
        <button key={k} className="rounded-lg border-2 border-acid bg-acid/10 px-2 py-1 font-display text-[10px] text-acid active:scale-95" onClick={() => onAdd(k)}>
          + {NODE_NAME[k]} <span className="text-volt">{PRICE[k]}</span>
        </button>
      ))}
      <span className="flex-1" />
      <div className="flex gap-1">
        {(['move', 'cable', 'delete'] as Tool[]).map((x) => (
          <button
            key={x}
            aria-pressed={tool === x}
            className={`rounded-lg border-2 px-2 py-1 text-[11px] ${tool === x ? (x === 'delete' ? 'border-ember bg-ember/20 text-ember' : 'border-cyan bg-cyan/15 text-cyan') : 'border-edge text-white/60'}`}
            onClick={() => onTool(x)}
          >
            {x === 'move' ? `✥ ${t('Select')}` : x === 'cable' ? `⌇ ${t('Cable')}` : `✕ ${t('Del')}`}
          </button>
        ))}
      </div>
    </div>
  )
}

/** The client's needs, the growth table and the prices. */
function Brief({ m, open }: { m: DesignMission; open?: boolean }) {
  return (
    <details open={open} className="mb-2 rounded-xl border border-cyan/40 bg-cyan/5 p-3 text-sm">
      <summary className="cursor-pointer font-display text-xs tracking-widest text-cyan">{t('WHAT THE CLIENT NEEDS')}</summary>
      <ul className="mt-2 grid gap-1.5 text-white/80">
        {m.needs.map((n) => (
          <li key={n} dir={dirOf(n)} className="flex gap-2">
            <span className="text-cyan">›</span>
            <span>{n}</span>
          </li>
        ))}
      </ul>
      <table className="mt-3 w-full text-start text-xs text-white/75">
        <thead>
          <tr className="text-white/50">
            <th className="py-1 text-start font-normal">{t('Group')}</th>
            <th className="py-1 text-start font-normal">{t('On the canvas')}</th>
            <th className="py-1 text-end font-normal">{t('Today')}</th>
            <th className="py-1 text-end font-normal">{t('In 2 years')}</th>
          </tr>
        </thead>
        <tbody>
          {m.segments.map((s) => (
            <tr key={s.name} className="border-t border-edge">
              <td className="py-1">{s.name}</td>
              <td className="py-1">{s.members.join(', ')}</td>
              <td className="py-1 text-end tabular-nums">{s.now}</td>
              <td className="py-1 text-end text-volt tabular-nums">{s.hosts}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-white/75">
        {t('Address block:')} <bdi className="text-acid">{m.block}</bdi> · {t('Budget:')} <span className="text-volt">{t('{n} credits', { n: m.budget })}</span>
      </p>
      <p className="mt-1 text-xs text-white/60">
        {t('Router {router}, switch {switch}, cable {cable}, leased line between two routers {line}.', {
          router: PRICE.router,
          switch: PRICE.switch,
          cable: CABLE_PRICE,
          line: LINE_PRICE,
        })}
      </p>
    </details>
  )
}

function Findings({ findings, onInspect }: { findings: Finding[]; onInspect?: (f: Finding) => void }) {
  return (
    <div className="mt-2 grid gap-3 text-sm">
      {GROUPS.filter((g) => findings.some((f) => f.group === g)).map((g) => (
        <div key={g}>
          <div className="font-display text-[10px] tracking-widest text-white/50">{GROUP[g]}</div>
          <ul className="mt-1 grid gap-1">
            {findings
              .filter((f) => f.group === g)
              .map((f) => {
                const look = !f.ok && onInspect && (f.sb || (f.path && f.path.length > 1))
                return (
                  <li key={f.label} className="flex items-start gap-2">
                    <span className={f.ok ? 'text-acid' : 'text-ember'}>{f.ok ? '✓' : '✕'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="text-white/85">{f.label}</span>
                      {f.detail && <span className={`block text-xs ${f.ok ? 'text-white/50' : 'text-ember'}`}>{f.detail}</span>}
                    </span>
                    {look && (
                      <button className="shrink-0 rounded-lg border border-cyan px-2 py-0.5 text-[11px] text-cyan" onClick={() => onInspect(f)}>
                        {t('Show me')}
                      </button>
                    )}
                  </li>
                )
              })}
          </ul>
        </div>
      ))}
    </div>
  )
}

function Won({
  m,
  sb,
  spent,
  tests,
  onExit,
  onImprove,
  onClaim,
}: {
  m: DesignMission
  sb: Net
  spent: number
  tests: number
  onExit: () => void
  onImprove: () => void
  onClaim: () => void
}) {
  const weak = useMemo(() => weakPoints(m, sb), [m, sb])
  const plan = useMemo(() => addressPlan(m, sb), [m, sb])
  const goals: [boolean, string][] = [
    [true, t('It held')],
    [spent <= m.par, spent <= m.par ? t('Lean: {spent} credits', { spent }) : t('Lean: {par} credits or less (yours: {spent})', { par: m.par, spent })],
    [tests <= LEAN_TESTS, t('Planned: {n} stress tests or fewer (yours: {tests})', { n: LEAN_TESTS, tests })],
  ]
  return (
    <Shell onExit={onExit} progress={1}>
      <div className="flex flex-1 flex-col gap-4">
        <div className="text-center">
          <span className="anim-hop inline-block">
            <Byte size={72} mood="happy" />
          </span>
          <h2 className="font-display text-2xl text-acid">{t('THE DESIGN HOLDS')}</h2>
          <div className="mt-1 text-2xl">
            <Stars n={starsFor(m, spent, tests)} />
          </div>
        </div>
        <ul className="grid gap-1 rounded-xl border-2 border-edge bg-panel/60 p-3 text-sm">
          {goals.map(([ok, text]) => (
            <li key={text} className={ok ? 'text-white/85' : 'text-white/50'}>
              <span className={ok ? 'text-volt' : 'text-white/40'}>{ok ? '★' : '☆'}</span> {text}
            </li>
          ))}
        </ul>
        <section className="rounded-xl border-2 border-edge bg-panel/60 p-3 text-sm">
          <h3 className="font-display text-xs tracking-widest text-cyan">{t('YOUR ADDRESS PLAN')}</h3>
          <ul className="mt-2 grid gap-1">
            {plan.map(({ seg, subnet, holds }) => (
              <li key={seg.name} className="flex justify-between gap-2">
                <span>
                  {seg.name} <bdi className="text-acid">{subnet && `${ipStr(netOf(subnet.addr, subnet.mask))}/${maskLen(subnet.mask)}`}</bdi>
                </span>
                <span className="text-white/60">{t('needs {need}, holds {holds}', { need: seg.hosts, holds: holds ?? 0 })}</span>
              </li>
            ))}
          </ul>
        </section>
        {weak.length > 0 && (
          <section className="rounded-xl border-2 border-ember/40 bg-ember/5 p-3 text-sm">
            <h3 className="font-display text-xs tracking-widest text-ember">{t('STILL A SINGLE POINT OF FAILURE')}</h3>
            <p className="mt-1 text-xs text-white/60">{t('The client accepted these. Can you say what each one would cost to remove?')}</p>
            <ul className="mt-2 grid gap-1">
              {weak.map((w) => (
                <li key={w.name} className="flex justify-between gap-2">
                  <bdi dir="ltr">{w.name}</bdi>
                  <span className="text-white/60">{tn(w.lost, 'takes down {n} connection', 'takes down {n} connections')}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="rounded-xl border-2 border-acid/40 bg-acid/5 p-3 text-sm">
          <h3 className="font-display text-xs tracking-widest text-acid">{t('DESIGN REVIEW')}</h3>
          <ul className="mt-2 grid gap-2 text-white/80">
            {m.review.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>
      </div>
      <button className="neon-btn mt-4 bg-acid text-void" onClick={onClaim}>
        {t('Claim XP')}
      </button>
      <button className="mt-3 mb-6 text-center text-sm text-cyan underline" onClick={onImprove}>
        {t('Keep improving this design')}
      </button>
    </Shell>
  )
}
