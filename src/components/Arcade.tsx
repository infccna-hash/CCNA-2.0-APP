import { isRtl, t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { norm } from '../game/cli'
import { game, rankFor, useGame } from '../game/store'
import { nextQuestion, type SubnetQ } from '../game/subnet'
import { sfx } from '../game/sfx'
import { Byte } from './Characters'
import { fx, useCountUp } from './Fx'
import { Shell } from './LessonPlayer'

const SECONDS = 60
const PENALTY = 3

/** Subnet Arcade: answer as many generated subnetting questions as you can in 60 seconds. */
export function Arcade({ onBack }: { onBack: () => void }) {
  const save = useGame()
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready')
  const [run, setRun] = useState(0)
  const [result, setResult] = useState<{ score: number; best: boolean; xp: number } | null>(null)

  if (phase === 'ready')
    return (
      <Shell onExit={onBack}>
        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <div className="text-xs tracking-[0.3em] text-white/40">{t('UNDERCITY ARCADE')}</div>
          <h1 className="glitch-text font-display text-4xl text-volt glow-volt" data-text={t('SUBNET ARCADE')}>
            {t('SUBNET ARCADE')}
          </h1>
          <span className="anim-hop">
            <Byte size={80} mood="happy" />
          </span>
          <p className="max-w-xs text-white/70">
            {t('{n} seconds. Hosts, masks, networks, broadcasts. Every right answer scores. A miss costs {penalty} seconds.', { n: SECONDS, penalty: PENALTY })}
          </p>
          <p className="text-sm text-white/50">
            {t('Best:')} <span className="text-volt">{save.arcadeBest}</span>
          </p>
        </div>
        <button
          className="neon-btn bg-volt text-void"
          onClick={() => {
            sfx.play('combo')
            setRun((r) => r + 1)
            setPhase('play')
          }}
        >
          {t('Insert coin')}
        </button>
      </Shell>
    )

  if (phase === 'play')
    return (
      <Run
        key={run}
        onExit={onBack}
        onOver={(score) => {
          const best = score > save.arcadeBest
          const xp = Math.min(30, score * 2)
          game.setArcadeBest(score)
          game.track('arcade', score, 'max')
          if (xp > 0) game.finish({ xp, accuracy: 0 })
          sfx.play(best && score > 0 ? 'rankup' : 'win')
          if (best && score > 0) fx.confetti()
          setResult({ score, best, xp })
          setPhase('over')
        }}
      />
    )

  return (
    <Shell onExit={onBack}>
      <Over result={result!} rank={rankFor(save.xp).name} />
      <div className="grid gap-3">
        <button className="neon-btn bg-volt text-void" onClick={() => setPhase('ready')}>
          {t('Play again')}
        </button>
        <button className="neon-btn border-2 border-edge bg-transparent text-white/70" onClick={onBack}>
          {t('Back to map')}
        </button>
      </div>
    </Shell>
  )
}

function Over({ result, rank }: { result: { score: number; best: boolean; xp: number }; rank: string }) {
  const shown = useCountUp(result.score)
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="text-xs tracking-[0.3em] text-white/40">{t('GAME OVER')}</div>
      <div className="font-display text-7xl text-volt glow-volt">{shown}</div>
      {result.best && result.score > 0 && <p className="anim-combo font-display text-pink glow-pink">{t('NEW BEST')}</p>}
      <p className="text-white/60">
        <bdi dir="ltr">+{result.xp} XP</bdi> · {rank}
      </p>
    </div>
  )
}

function Run({ onExit, onOver }: { onExit: () => void; onOver: (score: number) => void }) {
  const [q, setQ] = useState<SubnetQ>(nextQuestion)
  const [val, setVal] = useState('')
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [left, setLeft] = useState(SECONDS)
  const [miss, setMiss] = useState<string | null>(null)
  const done = useRef(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (left <= 0) {
      if (!done.current) {
        done.current = true
        onOver(score)
      }
      return
    }
    if (left <= 5) sfx.play('tick')
    const t = setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  useEffect(() => input.current?.focus(), [q])

  const submit = () => {
    if (!val.trim() || done.current) return
    const r = input.current?.getBoundingClientRect()
    const at = r ? { x: r.left + r.width / 2, y: r.top } : undefined
    if (q.accept.some((a) => norm(a) === norm(val))) {
      const n = streak + 1
      setScore((s) => s + 1)
      setStreak(n)
      fx.burst('var(--color-volt)', at)
      fx.text(n >= 3 ? `+1 · x${n}` : '+1', 'var(--color-volt)', at)
      fx.buzz(10)
      sfx.play(n >= 3 && n % 3 === 0 ? 'combo' : 'correct')
      setMiss(null)
    } else {
      setStreak(0)
      setLeft((s) => Math.max(0, s - PENALTY))
      fx.text(`-${PENALTY}s`, 'var(--color-ember)', at)
      fx.shake()
      fx.buzz([20, 40, 20])
      sfx.play('wrong')
      setMiss(`${q.prompt} ${isRtl() ? '←' : '→'} ${q.answer}`)
    }
    setVal('')
    setQ(nextQuestion())
  }

  return (
    <Shell
      onExit={onExit}
      progress={left / SECONDS}
      right={<span className={`font-display text-volt ${left <= 10 ? 'anim-urgent text-ember' : ''}`}>{left}s</span>}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs tracking-[0.3em] text-white/40">{t('SCORE')}</span>
        {streak >= 2 && (
          <span key={streak} className="anim-combo rounded-full bg-volt px-2 py-0.5 font-display text-[10px] text-void">
            ϟ x{streak}
          </span>
        )}
      </div>
      <div key={score} className="anim-pop font-display text-5xl text-volt glow-volt">
        {score}
      </div>
      <div key={q.prompt + score} className="anim-slide mt-8">
        <h2 className="mb-5 text-2xl leading-snug">{q.prompt}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <input
            ref={input}
            value={val}
            inputMode={q.keypad}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => setVal(e.target.value)}
            dir="ltr"
            placeholder={t('Answer')}
            className="w-full rounded-xl border-2 border-edge bg-panel p-4 text-center text-2xl text-white outline-none focus:border-volt"
            aria-label={t('Answer')}
          />
          <button className="neon-btn mt-4 w-full bg-volt text-void" disabled={!val.trim()}>
            {t('Fire')}
          </button>
        </form>
      </div>
      {miss && <p className="mt-4 text-center text-sm text-ember">{t('Missed: {what}', { what: miss })}</p>}
    </Shell>
  )
}
