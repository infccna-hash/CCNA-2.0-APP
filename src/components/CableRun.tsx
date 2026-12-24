import { t } from '../i18n'
import { useState } from 'react'
import {
  CABLE_NAME,
  type Cable,
  type Node,
  type RunLink,
  NODE_NAME,
  distance,
  makeRun,
  rightCable,
  rxPins,
  txPins,
  why,
  wiring,
} from '../game/cabling'
import { game, rankFor, useGame } from '../game/store'
import { sfx } from '../game/sfx'
import { fx, useCountUp } from './Fx'
import { DeviceShape } from './Labs'
import { Shell } from './LessonPlayer'
import { ink } from '../game/theme'

// Cable Run: one link at a time, pick the cable. Auto MDI-X is off, so the cable type matters.

const LINKS = 12
const CABLES: Cable[] = ['straight', 'crossover', 'multimode', 'singlemode']

export function CableRun({ onBack }: { onBack: () => void }) {
  const save = useGame()
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready')
  const [run, setRun] = useState(0)
  const [result, setResult] = useState<{ score: number; best: boolean; xp: number; missed: RunLink[] } | null>(null)

  if (phase === 'ready')
    return (
      <Shell onExit={onBack}>
        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <h1 className="glitch-text font-display text-3xl text-acid" data-text={t('CABLE RUN')} style={{ textShadow: '0 0 10px color-mix(in srgb, var(--color-acid) 60%, transparent)' }}>
            {t('CABLE RUN')}
          </h1>
          <p className="max-w-xs text-white/70">{t('NULL switched off Auto MDI-X. Pick the cable for each link, or it stays dark.')}</p>
          <ul className="max-w-xs space-y-2 text-start text-sm text-white/70">
            <li>
              {t('Same kind (switch-switch, router-router, PC-PC): crossover. Routers, PCs, servers and firewalls all count as one kind: they send on pins 1-2. Switches send on 3-6.')}
            </li>
            <li>
              {t('Different kinds (PC-switch, router-switch): straight-through.')}
            </li>
            <li>
              {t('Over 100 m: fiber. A few hundred meters: multimode. Kilometers: single-mode.')}
            </li>
          </ul>
          <p className="text-sm text-white/50">
            {t('{n} links. Best:', { n: LINKS })} <span className="text-acid">{save.runBest}</span>/{LINKS}
          </p>
        </div>
        <button
          className="neon-btn mt-5 bg-acid text-void"
          onClick={() => {
            sfx.play('combo')
            setRun((r) => r + 1)
            setPhase('play')
          }}
        >
          {t('Start cabling')}
        </button>
      </Shell>
    )

  if (phase === 'play')
    return (
      <Play
        key={run}
        onExit={onBack}
        onOver={(score, missed) => {
          const best = score > save.runBest
          const xp = score
          game.setRunBest(score)
          if (xp > 0) game.finish({ xp, accuracy: score / LINKS })
          sfx.play(best ? 'rankup' : 'win')
          if (best) fx.confetti()
          setResult({ score, best, xp, missed })
          setPhase('over')
        }}
      />
    )

  return (
    <Shell onExit={onBack}>
      <Over result={result!} rank={rankFor(save.xp).name} />
      <div className="mt-5 grid gap-3">
        <button
          className="neon-btn bg-acid text-void"
          onClick={() => {
            setRun((r) => r + 1)
            setPhase('play')
          }}
        >
          {t('Run it again')}
        </button>
        <button className="neon-btn border-2 border-edge bg-transparent text-white/70" onClick={onBack}>
          {t('Back to map')}
        </button>
      </div>
    </Shell>
  )
}

function Over({ result, rank }: { result: { score: number; best: boolean; xp: number; missed: RunLink[] }; rank: string }) {
  const shown = useCountUp(result.score)
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="font-display text-7xl text-acid" style={{ textShadow: '0 0 16px var(--color-acid)' }}>
        {shown}
        <span className="text-3xl text-white/40">/{LINKS}</span>
      </div>
      <p className="text-white/60">
        {t('links lit')} · <bdi dir="ltr">+{result.xp} XP</bdi> · {rank}
      </p>
      {result.best && <p className="anim-combo font-display text-pink glow-pink">{t('NEW BEST')}</p>}
      {result.missed.length > 0 ? (
        <div className="w-full">
          <p className="mb-2 text-sm text-white/60">{t('Look at these again:')}</p>
          <ul className="space-y-2 text-start">
            {result.missed.map((l, i) => (
              <li key={i} className="rounded-xl border-2 border-edge bg-panel p-3 text-sm">
                <b className="text-white">
                  {NODE_NAME[l.a]} - {NODE_NAME[l.b]}, {distance(l.meters)}
                </b>
                : <span className="text-acid">{CABLE_NAME[rightCable(l.a, l.b, l.meters)]}</span>
                <p className="mt-1 text-white/55">{why(l.a, l.b, l.meters)}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-acid">{t('Every link lit on the first try.')}</p>
      )}
    </div>
  )
}

function Play({ onExit, onOver }: { onExit: () => void; onOver: (score: number, missed: RunLink[]) => void }) {
  const [links] = useState(() => makeRun(LINKS))
  const [i, setI] = useState(0)
  const [pick, setPick] = useState<Cable | null>(null)
  const [score, setScore] = useState(0)
  const [missed, setMissed] = useState<RunLink[]>([])
  const l = links[i]
  const right = rightCable(l.a, l.b, l.meters)
  const ok = pick === right

  const choose = (c: Cable) => {
    if (pick) return
    setPick(c)
    if (c === right) {
      setScore((s) => s + 1)
      fx.burst('var(--color-acid)')
      fx.buzz(10)
      sfx.play('correct')
    } else {
      setMissed((m) => [...m, l])
      fx.shake()
      fx.buzz([20, 40, 20])
      sfx.play('wrong')
    }
  }

  const next = () => {
    if (i + 1 === LINKS) return onOver(score, missed)
    setPick(null)
    setI(i + 1)
  }

  return (
    <Shell onExit={onExit} progress={(i + (pick ? 1 : 0)) / LINKS} right={<span className="font-display text-acid">{score}</span>}>
      <div className="text-xs tracking-[0.3em] text-white/40">
        {t('LINK {i} OF {n} · AUTO MDI-X OFF', { i: i + 1, n: LINKS })}
      </div>
      <div key={i} className="anim-slide">
        <LinkView link={l} cable={pick ? right : null} ok={ok} />
        <div className="mt-4 grid grid-cols-2 gap-3">
          {CABLES.map((c) => (
            <button
              key={c}
              disabled={!!pick}
              onClick={() => choose(c)}
              className={`chip h-16 text-sm ${pick ? (c === right ? 'good' : c === pick ? 'bad' : 'used') : ''}`}
            >
              {CABLE_NAME[c]}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 min-h-24" aria-live="polite">
        {pick && (
          <div className={`anim-rise rounded-xl border-2 p-3 text-sm ${ok ? 'border-acid/60 bg-acid/5' : 'border-ember/60 bg-ember/5'}`}>
            <p className={`font-display text-xs ${ok ? 'text-acid' : 'text-ember'}`}>{ok ? t('LINK UP') : t("IT'S {cable}", { cable: CABLE_NAME[right].toUpperCase() })}</p>
            <p className="mt-1 text-white/75">{why(l.a, l.b, l.meters)}</p>
            {(right === 'straight' || right === 'crossover') && <Pins a={l.a} b={l.b} cable={right} />}
          </div>
        )}
      </div>
      {pick && (
        <button className="neon-btn mt-auto bg-acid text-void" onClick={next}>
          {i + 1 === LINKS ? t('Finish') : t('Next link')}
        </button>
      )}
    </Shell>
  )
}

function Icon({ n, x, color }: { n: Node; x: number; color: string }) {
  return (
    <g transform={`translate(${x} 14)`}>
      {n === 'firewall' ? (
        <>
          <rect x="-5" y="-4" width="10" height="8" rx="0.6" fill="var(--color-device)" stroke={color} strokeWidth="0.7" />
          <path d="M-5 -1.3H5M-5 1.3H5M-1.5 -4V-1.3M2.5 -1.3V1.3M-2.5 1.3V4M1.5 1.3V4" stroke={color} strokeWidth="0.45" />
        </>
      ) : (
        <DeviceShape kind={n} stroke={color} />
      )}
      <text y="9" fontSize="3" fill={ink(80)} textAnchor="middle" fontFamily="Orbitron, sans-serif">
        {NODE_NAME[n]}
      </text>
    </g>
  )
}

/** The two devices and the run between them; the cable lights up once chosen. */
function LinkView({ link, cable, ok }: { link: RunLink; cable: Cable | null; ok: boolean }) {
  const fiber = cable === 'multimode' || cable === 'singlemode'
  const color = cable ? (ok ? 'var(--color-acid)' : 'var(--color-ember)') : ink(25)
  return (
    <svg
      viewBox="0 0 100 28"
      className="mt-3 w-full rounded-xl border-2 border-edge bg-black/50"
      role="img"
      aria-label={`${NODE_NAME[link.a]} - ${NODE_NAME[link.b]}, ${distance(link.meters)}`}
    >
      <line x1="20" y1="14" x2="80" y2="14" stroke={color} strokeWidth={fiber ? 0.6 : 1} strokeDasharray={cable ? undefined : '2 1.5'} />
      <text x="50" y="11" fontSize="3.6" fill="var(--color-white)" textAnchor="middle" fontFamily="monospace">
        {distance(link.meters)}
      </text>
      <Icon n={link.a} x={13} color="var(--color-acid)" />
      <Icon n={link.b} x={87} color="var(--color-acid)" />
    </svg>
  )
}

/** Pin map for copper: which send pins land on which receive pins. */
function Pins({ a, b, cable }: { a: Node; b: Node; cable: Cable }) {
  const map = wiring(cable)
  const y = (p: number) => ({ 1: 4, 2: 10, 3: 16, 6: 22 })[p]!
  const role = (n: Node, p: number) => (txPins(n).includes(String(p)) ? 'TX' : rxPins(n).includes(String(p)) ? 'RX' : '')
  return (
    <svg viewBox="0 0 100 27" className="mt-2 w-full" role="img" aria-label={t('{cable} pin map', { cable: CABLE_NAME[cable] })}>
      <text x="4" y="2.5" fontSize="2.6" fill={ink(53)}>
        {NODE_NAME[a]}
      </text>
      <text x="96" y="2.5" fontSize="2.6" fill={ink(53)} textAnchor="end">
        {NODE_NAME[b]}
      </text>
      {map.map(([p, q]) => (
        <g key={p}>
          <line x1="22" y1={y(p)! + 1.5} x2="78" y2={y(q)! + 1.5} stroke={role(a, p) === 'TX' ? 'var(--color-acid)' : 'var(--color-cyan)'} strokeWidth="0.6" />
          <text x="4" y={y(p)! + 2.5} fontSize="3" fill="var(--color-white)" fontFamily="monospace">
            pin {p} {role(a, p)}
          </text>
          <text x="96" y={y(q)! + 2.5} fontSize="3" fill="var(--color-white)" fontFamily="monospace" textAnchor="end">
            {role(b, q)} pin {q}
          </text>
        </g>
      ))}
    </svg>
  )
}
