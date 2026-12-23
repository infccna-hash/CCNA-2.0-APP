import { t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { COPPER, COPPER_LENGTH, matchBoard, type Column } from '../game/ethernet'
import { game, rankFor, useGame } from '../game/store'
import { sfx } from '../game/sfx'
import { fx, useCountUp } from './Fx'
import { Shell } from './LessonPlayer'

const SECONDS = 60
const PENALTY = 3

const COLUMN_NAMES: Record<Column, string> = {
  speed: t('Speed'),
  name: t('Common name'),
  ieee: t('IEEE standard'),
  informal: t('Informal name'),
}

interface RunResult {
  score: number
  missed: number[] // rows of COPPER that were mixed up
}

/** Cable Match: pair up the copper Ethernet standards against the clock. */
export function CableMatch({ onBack }: { onBack: () => void }) {
  const save = useGame()
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready')
  const [result, setResult] = useState<(RunResult & { best: boolean; xp: number }) | null>(null)

  if (phase === 'ready')
    return (
      <Shell onExit={onBack}>
        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <h1 className="glitch-text font-display text-3xl text-volt glow-volt" data-text={t('CABLE MATCH')}>
            {t('CABLE MATCH')}
          </h1>
          <p className="max-w-xs text-white/70">{t('Only the letters after 802.3 need memorizing. Slowest to fastest, say:')}</p>
          <Trick />
          <ul className="max-w-xs space-y-1 text-start text-sm text-white/60">
            <li>
              {t('1000BASE-T is just the speed in Mbps. 10G means 10 Gbps, T means twisted pair.')}
            </li>
            <li>
              {t('{length} is the maximum length for all four.', { length: COPPER_LENGTH })}
            </li>
          </ul>
          <p className="text-sm text-white/50">
            {t('{n} seconds. A wrong pair costs {penalty}s. Best:', { n: SECONDS, penalty: PENALTY })} <span className="text-volt">{save.cableBest}</span>
          </p>
        </div>
        <button
          className="neon-btn mt-5 bg-volt text-void"
          onClick={() => {
            sfx.play('combo')
            setPhase('play')
          }}
        >
          {t('Start matching')}
        </button>
      </Shell>
    )

  if (phase === 'play')
    return (
      <Run
        onExit={onBack}
        onOver={(r) => {
          const best = r.score > save.cableBest
          const xp = Math.min(30, r.score)
          game.setCableBest(r.score)
          if (xp > 0) game.finish({ xp, accuracy: 0 })
          sfx.play(best ? 'rankup' : 'win')
          if (best) fx.confetti()
          setResult({ ...r, best, xp })
          setPhase('over')
        }}
      />
    )

  return (
    <Shell onExit={onBack}>
      <Over result={result!} rank={rankFor(save.xp).name} />
      <div className="mt-5 grid gap-3">
        <button className="neon-btn bg-volt text-void" onClick={() => setPhase('play')}>
          {t('Play again')}
        </button>
        <button className="neon-btn border-2 border-edge bg-transparent text-white/70" onClick={onBack}>
          {t('Back to map')}
        </button>
      </div>
    </Shell>
  )
}

/** The memory trick: one word per standard, with its letters lit. */
function Trick() {
  return (
    <div>
      <div dir="ltr" className="grid grid-cols-4 gap-2">
        {COPPER.map((c) => (
          <div key={c.ieee} className="rounded-xl border-2 border-edge bg-panel px-1 py-3">
            <div className="text-sm text-white/50">
              <b className="text-volt">{c.hook.slice(0, c.letters.length)}</b>
              {c.hook.slice(c.letters.length)}
            </div>
            <div className="mt-2 text-sm text-white">{c.ieee}</div>
            <div className="text-xs text-cyan">{c.speed}</div>
          </div>
        ))}
      </div>
      <p dir="ltr" className="mt-2 text-sm text-white/50">"I, U, ABducted AN alien."</p>
    </div>
  )
}

function Over({ result, rank }: { result: RunResult & { best: boolean; xp: number }; rank: string }) {
  const shown = useCountUp(result.score)
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="font-display text-7xl text-volt glow-volt">{shown}</div>
      <p className="text-white/60">
        {t('pairs matched')} · +{result.xp} XP · {rank}
      </p>
      {result.best && <p className="anim-combo font-display text-pink glow-pink">{t('NEW BEST')}</p>}
      {result.missed.length > 0 ? (
        <div className="w-full">
          <p className="mb-2 text-sm text-white/60">{t('You mixed these up:')}</p>
          <ul className="space-y-2">
            {result.missed.map((i) => (
              <li key={i} className="rounded-xl border-2 border-edge bg-panel p-3 text-sm">
                <b className="text-volt">{COPPER[i].ieee}</b> · {COPPER[i].speed} · {COPPER[i].name} · {COPPER[i].informal}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        result.score > 0 && <p className="text-acid">{t('No mix-ups.')}</p>
      )}
    </div>
  )
}

function Run({ onExit, onOver }: { onExit: () => void; onOver: (r: RunResult) => void }) {
  const [round, setRound] = useState(0)
  const [board, setBoard] = useState(() => matchBoard(0))
  const [picked, setPicked] = useState<{ side: 0 | 1; row: number } | null>(null)
  const [matched, setMatched] = useState<number[]>([])
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [missed, setMissed] = useState<number[]>([])
  const [correction, setCorrection] = useState<string | null>(null)
  const [left, setLeft] = useState(SECONDS)
  const done = useRef(false)

  useEffect(() => {
    if (left <= 0) {
      if (!done.current) {
        done.current = true
        onOver({ score, missed: [...missed].sort() })
      }
      return
    }
    if (left <= 5) sfx.play('tick')
    const t = setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  const tap = (side: 0 | 1, row: number) => {
    if (left <= 0) return
    if (!picked || picked.side === side) {
      setPicked(picked?.row === row ? null : { side, row })
      return
    }
    setPicked(null)
    if (picked.row === row) {
      const n = streak + 1
      setScore(score + 1)
      setStreak(n)
      setCorrection(null)
      fx.burst('var(--color-volt)')
      fx.buzz(10)
      sfx.play(n % 4 === 0 ? 'combo' : 'correct')
      if (matched.length + 1 === COPPER.length) {
        setRound(round + 1)
        setBoard(matchBoard(round + 1))
        setMatched([])
      } else setMatched([...matched, row])
    } else {
      const [a, b] = board.columns
      const first = COPPER[picked.row]
      setStreak(0)
      setMissed([...new Set([...missed, picked.row, row])])
      setCorrection(picked.side === 0 ? `${first[a]} = ${first[b]}` : `${first[b]} = ${first[a]}`)
      setLeft((s) => Math.max(0, s - PENALTY))
      fx.text(`-${PENALTY}s`, 'var(--color-ember)')
      fx.shake()
      fx.buzz([20, 40, 20])
      sfx.play('wrong')
    }
  }

  return (
    <Shell
      onExit={onExit}
      progress={left / SECONDS}
      right={<span className={`font-display ${left <= 10 ? 'anim-urgent text-ember' : 'text-volt'}`}>{left}s</span>}
    >
      <div className="flex items-center gap-4">
        <div key={`score-${score}`} className="anim-pop font-display text-5xl text-volt glow-volt" aria-label={t('Score {n}', { n: score })}>
          {score}
        </div>
        {streak >= 2 && (
          <span key={`streak-${streak}`} className="anim-combo rounded-full bg-volt px-2 py-0.5 font-display text-[10px] text-void">
            ϟ x{streak}
          </span>
        )}
      </div>
      <div key={round} className="anim-slide mt-6 grid grid-cols-2 gap-3">
        {([0, 1] as const).map((side) => (
          <div key={side} className="grid content-start gap-3">
            <h2 className="text-center text-sm text-white/60">{COLUMN_NAMES[board.columns[side]]}</h2>
            {(side === 0 ? board.left : board.right).map((row) => {
              const gone = matched.includes(row)
              const on = picked?.side === side && picked.row === row
              return (
                <button
                  key={row}
                  disabled={gone}
                  aria-pressed={on}
                  onClick={() => tap(side, row)}
                  className={`chip h-[4.5rem] text-base leading-snug ${gone ? 'used' : on ? 'selected' : ''}`}
                >
                  {COPPER[row][board.columns[side]]}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div className="mt-5 min-h-14 text-center" aria-live="polite">
        {correction && (
          <>
            <p dir="ltr" className="text-ember">{correction}</p>
            <p className="mt-1 text-sm text-white/50">{t('Slow to fast: {trick}', { trick: 'I, U, ABducted AN alien' })}</p>
          </>
        )}
      </div>
    </Shell>
  )
}
