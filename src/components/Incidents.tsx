import { useEffect, useRef, useState } from 'react'
import { allLessons, districts } from '../content'
import { incidents } from '../content/incidents'
import { type Check, type Fault, type Incident, MAX_HINTS, breakNet, clock, drawFaults, liveFaults, passes } from '../game/incident'
import { promptOf, run } from '../game/sandbox/cli'
import { parseIp } from '../game/sandbox/model'
import { ping } from '../game/sandbox/net'
import { moveDevice } from '../game/sandbox/ops'
import { dirOf, t } from '../i18n'
import { sfx } from '../game/sfx'
import { useGame } from '../game/store'
import { Byte } from './Characters'
import { fx } from './Fx'
import { Shell } from './LessonPlayer'
import { Canvas, HOP_MS, SbConsole, type Term } from './Sandbox'

// Blackout runs: several faults at once, against the clock, on the Free Build network engine.

const colorOf = (districtId: string) => districts.find((d) => d.id === districtId)?.color ?? 'var(--color-cyan)'
const EXEC: Term = { mode: { m: 'exec' }, lines: [] }

export function IncidentList({ onBack, onOpen }: { onBack: () => void; onOpen: (id: string) => void }) {
  const s = useGame()
  const done = incidents.filter((i) => i.id in s.incidents).length
  return (
    <Shell
      onExit={onBack}
      progress={done / incidents.length}
      right={
        <span className="text-xs text-white/50">
          {done}/{incidents.length}
        </span>
      }
    >
      <div className="mb-5">
        <h1 className="glitch-text font-display text-2xl text-ember" data-text={t('BLACKOUT RUNS')}>
          {t('BLACKOUT RUNS')}
        </h1>
        <p className="mt-1 text-sm text-white/60">
          {t('Several faults at once, and a clock. The faults are drawn at random, so replays differ. Any fix that works counts.')}
        </p>
      </div>
      <div className="grid gap-2 pb-10">
        {incidents.map((i) => {
          const open = !!s.completed[i.requires]
          const best = s.incidents[i.id]
          const color = colorOf(i.district)
          return (
            <button
              key={i.id}
              disabled={!open}
              onClick={() => onOpen(i.id)}
              className="chip text-start disabled:opacity-40"
              style={{ borderColor: best !== undefined ? color : undefined }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm" style={{ color: open ? color : undefined }}>
                  {open ? '⚠' : '🔒'} {i.title}
                </span>
                <span className="shrink-0 text-[11px] text-white/60">
                  {t('{n} faults · {min} min', { n: i.draw, min: i.minutes })}
                </span>
              </div>
              <div className="mt-1 text-xs text-white/60">
                {open ? i.brief : t('Clear the mission "{mission}" to unlock.', { mission: allLessons.find((l) => l.id === i.requires)?.title ?? '' })}
              </div>
              {best !== undefined && <div className="mt-1 text-xs text-acid">✓ {t('restored · best time {time}', { time: clock(best * 1000) })}</div>}
            </button>
          )
        })}
      </div>
    </Shell>
  )
}

export function IncidentPlayer({
  inc,
  onExit,
  onRetry,
  onWin,
}: {
  inc: Incident
  onExit: () => void
  onRetry: () => void
  onWin: (usedMs: number, hints: number) => void
}) {
  const limit = inc.minutes * 60_000
  const [planted] = useState<Fault[]>(() => drawFaults(inc))
  const [start] = useState(() => breakNet(inc, planted))
  const [sb, setSb] = useState(start)
  const [phase, setPhase] = useState<'brief' | 'play' | 'won' | 'lost'>('brief')
  const [endsAt, setEndsAt] = useState(0)
  const [left, setLeft] = useState(limit)
  const [sel, setSel] = useState(inc.devices[0].name)
  const [terms, setTerms] = useState<Record<string, Term>>({})
  const [results, setResults] = useState<boolean[] | null>(null)
  const [stale, setStale] = useState(false) // config changed since the last test
  const [hints, setHints] = useState<string[]>([])
  const [anim, setAnim] = useState<{ path: string[]; ok: boolean; i: number } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const lastTick = useRef(0)
  const color = colorOf(inc.district)

  // The clock runs on real time, so a throttled background tab cannot stretch it.
  useEffect(() => {
    if (phase !== 'play') return
    const tick = () => {
      const ms = endsAt - Date.now()
      setLeft(Math.max(0, ms))
      const s = Math.ceil(ms / 1000)
      if (s <= 10 && s > 0 && s !== lastTick.current) {
        lastTick.current = s
        sfx.play('tick')
      }
      if (ms <= 0) {
        sfx.play('ko')
        fx.shake()
        setPhase('lost')
      }
    }
    tick()
    const timer = window.setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [phase, endsAt])

  useEffect(() => {
    if (!anim) return
    const more = anim.i < anim.path.length - 1
    const timer = window.setTimeout(() => setAnim(more ? { ...anim, i: anim.i + 1 } : null), more ? HOP_MS : 700)
    return () => clearTimeout(timer)
  }, [anim])

  if (phase === 'brief')
    return (
      <Shell onExit={onExit}>
        <div className="flex flex-1 flex-col justify-center gap-4">
          <div className="text-center">
            <div className="text-xs tracking-[0.3em] text-ember">{t('BLACKOUT RUN')}</div>
            <h1 className="mt-1 font-display text-3xl" style={{ color }}>
              {inc.title}
            </h1>
          </div>
          <p className="leading-relaxed text-white/80">{inc.brief}</p>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl border-2 border-edge bg-panel p-3">
              <div className="font-display text-2xl text-ember">{inc.draw}</div>
              <div className="text-xs text-white/60">{t('faults planted')}</div>
            </div>
            <div className="rounded-xl border-2 border-edge bg-panel p-3">
              <div className="font-display text-2xl text-volt">{clock(limit)}</div>
              <div className="text-xs text-white/60">{t('on the clock')}</div>
            </div>
          </div>
          <Design inc={inc} open />
          <p className="text-center text-xs text-white/50">{t('Faults can hide behind each other. Losing costs no hearts. The clock starts when you do.')}</p>
        </div>
        <button
          className="neon-btn mt-4 bg-ember text-void"
          onClick={() => {
            sfx.play('zap')
            setEndsAt(Date.now() + limit)
            setPhase('play')
          }}
        >
          {t('Start the clock')}
        </button>
      </Shell>
    )

  if (phase === 'won' || phase === 'lost') {
    const won = phase === 'won'
    const live = won ? [] : liveFaults(inc, sb, planted)
    return (
      <Shell onExit={onExit} progress={won ? 1 : 0}>
        <div className="flex flex-1 flex-col gap-4">
          <div className="text-center">
            <span className={`inline-block ${won ? 'anim-hop' : ''}`}>
              <Byte size={72} mood={won ? 'happy' : undefined} />
            </span>
            <h2 className={`font-display text-2xl ${won ? 'text-acid' : 'text-ember'}`}>{won ? t('POWER RESTORED') : t('OUT OF TIME')}</h2>
            <p className="mt-1 text-sm text-white/70">
              {won
                ? t('Every service is back in {time}, with {left} left.', { time: clock(limit - left), left: clock(left) })
                : live
                  ? t('You repaired {n} of {total} faults. Here is what was wrong.', { n: planted.length - live.length, total: planted.length })
                  : t(
                      'Something that was working got changed along the way, so repairing the planted faults alone would not be enough. Here is what was planted.',
                    )}
            </p>
          </div>
          {planted.map((f) => {
            const fixed = won || (live && !live.includes(f))
            return (
              <div key={f.id} className={`rounded-xl border-2 p-3 text-sm ${fixed ? 'border-acid/50 bg-acid/5' : 'border-ember/50 bg-ember/5'}`}>
                <div className={`font-display text-xs ${fixed ? 'text-acid' : 'text-ember'}`}>
                  {fixed ? '✓' : live ? '✕' : '•'} {f.title}
                </div>
                <p className="mt-1 text-white/75">{f.why}</p>
                <pre dir="ltr" className="mt-2 rounded-lg bg-black p-2 font-mono text-xs whitespace-pre-wrap text-acid">
                  {f.fix.map(([d, ...lines]) => [`${d}:`, ...lines.map((l) => `  ${l}`)].join('\n')).join('\n')}
                </pre>
              </div>
            )
          })}
        </div>
        <button className={`neon-btn mt-4 text-void ${won ? 'bg-acid' : 'bg-ember'}`} onClick={() => (won ? onWin(limit - left, hints.length) : onRetry())}>
          {won ? t('Claim XP') : t('Try again with new faults')}
        </button>
      </Shell>
    )
  }

  const device = sb.devices.find((d) => d.id === sel)!
  const term = terms[sel] ?? EXEC

  const send = (raw: string) => {
    const r = run(sb, sel, term.mode, raw)
    const echo = { text: `${promptOf(device, term.mode)} ${raw}`, tone: 'cmd' as const }
    setTerms({ ...terms, [sel]: { mode: r.mode, lines: [...term.lines, echo, ...r.out].slice(-300) } })
    if (r.sb !== sb) {
      if (JSON.stringify(r.sb) !== JSON.stringify(sb)) setStale(true)
      setSb(r.sb)
    }
    if (r.anim && r.anim.path.length > 1) setAnim({ ...r.anim, i: 0 })
    if (r.out.some((o) => o.tone === 'err')) sfx.play('wrong')
  }

  const test = () => {
    const now = inc.checks.map((c) => passes(sb, c))
    setResults(now)
    setStale(false)
    if (now.every(Boolean)) {
      setLeft(Math.max(0, endsAt - Date.now()))
      sfx.play('win')
      fx.confetti()
      fx.buzz([20, 40, 20])
      return setPhase('won')
    }
    sfx.play('wrong')
    fx.buzz(60)
    // Show where the first broken ping dies.
    const bad = inc.checks.find((c, i): c is Extract<Check, { to: string }> => !now[i] && 'to' in c)
    if (bad) {
      const p = ping(sb, bad.from, parseIp(bad.to)!)
      if (p.path.length > 1) setAnim({ path: p.path, ok: false, i: 0 })
    }
  }

  const hint = () => {
    sfx.play('tap')
    const live = liveFaults(inc, sb, planted)
    const next = live?.find((f) => !hints.includes(f.hint))
    const text =
      next?.hint ??
      (live
        ? t('You already have a hint for every fault that is left. Run the tests and read them again.')
        : t('Something that was working has been changed too. Compare with the design, or put the starting configs back.'))
    if (!hints.includes(text)) setHints([...hints, text])
  }

  const urgent = left <= 60_000
  return (
    <Shell
      onExit={onExit}
      progress={left / limit}
      right={
        <span role="timer" className={`font-display text-sm tabular-nums ${left <= 15_000 ? 'anim-urgent text-ember' : urgent ? 'text-ember' : 'text-volt'}`}>
          {clock(left)}
        </span>
      }
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg" style={{ color }}>
          ⚠ {inc.title}
        </h2>
        <span className="text-xs text-ember">{t('{n} faults planted', { n: inc.draw })}</span>
      </div>
      <Design inc={inc} />
      <Canvas
        sb={sb}
        sel={sel}
        tool="move"
        cableFrom={null}
        anim={anim}
        onTap={(id) => {
          sfx.play('tap')
          setSel(id)
        }}
        onMove={(id, x, y) => setSb((s) => moveDevice(s, id, x, y))}
        onCut={() => {}}
      />
      <ul className={`my-2 grid gap-1 rounded-xl border border-edge bg-panel/60 p-2 text-sm ${stale ? 'opacity-60' : ''}`}>
        {inc.checks.map((c, i) => (
          <li key={c.label} className="flex items-center gap-2">
            <span className={!results ? 'text-white/40' : results[i] ? 'text-acid' : 'text-ember'}>{!results ? '○' : results[i] ? '✓' : '✕'}</span>
            <span className="text-white/80">{c.label}</span>
          </li>
        ))}
        {stale && <li className="text-[11px] text-white/60">{t('Changed since the last test. Run it again.')}</li>}
      </ul>
      <div className="mb-2 flex items-center gap-2">
        <button className="neon-btn flex-1 bg-acid py-2 text-sm text-void" onClick={test}>
          ▶ {t('Test every service')}
        </button>
        <button
          className="neon-btn border-2 border-volt bg-transparent px-3 py-2 text-sm text-volt"
          disabled={hints.length >= MAX_HINTS}
          onClick={hint}
        >
          {t('Hint {n}/3', { n: hints.length })}
        </button>
      </div>
      {hints.length > 0 && (
        <div className="anim-rise mb-2 flex items-start gap-2 rounded-xl border border-volt/40 bg-volt/5 p-2 text-sm">
          <Byte size={34} />
          <div className="grid gap-1">
            {hints.map((h) => (
              <p key={h} className="text-white/85">
                {h}
              </p>
            ))}
          </div>
        </div>
      )}
      <SbConsole key={sel} device={device} term={term} onSend={send} lab />
      <button
        className={`mt-2 mb-8 self-end text-[11px] ${confirmReset ? 'text-ember' : 'text-white/50'}`}
        onBlur={() => setConfirmReset(false)}
        onClick={() => {
          if (!confirmReset) return setConfirmReset(true)
          setSb(start)
          setTerms({})
          setResults(null)
          setStale(false)
          setConfirmReset(false)
        }}
      >
        {confirmReset ? t('Tap again: this undoes your repairs too') : t('Put the starting configs back')}
      </button>
    </Shell>
  )
}

/** How the network is supposed to look: the reference to compare against. */
function Design({ inc, open }: { inc: Incident; open?: boolean }) {
  return (
    <details open={open} className="mb-2 rounded-xl border border-cyan/40 bg-cyan/5 p-2 text-xs">
      <summary className="cursor-pointer font-display tracking-widest text-cyan">{t('THE DESIGN')}</summary>
      <ul className="mt-2 grid gap-1 font-mono text-white/75">
        {inc.ticket.map((line) => (
          <li key={line} dir={dirOf(line)}>
            › {line}
          </li>
        ))}
      </ul>
    </details>
  )
}
