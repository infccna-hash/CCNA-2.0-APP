import { useEffect, useState } from 'react'
import type { Boss, Challenge } from '../game/types'
import { RIGHT, WRONG, pick } from '../game/quips'
import { ChallengeView, TYPE_LABEL, answerText } from './Challenges'
import { NullFace } from './Characters'
import { Feedback } from './Feedback'
import { Heart, fmt } from './Hud'
import { Shell } from './LessonPlayer'

function sample<T>(arr: T[], n: number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, n)
}

export function BossBattle({
  boss,
  pool,
  onExit,
  onWin,
  onLose,
}: {
  boss: Boss
  pool: Challenge[]
  onExit: () => void
  onWin: (accuracy: number) => void
  onLose: () => void
}) {
  // Rules that always agree: win with `hp` hits, lose when every shield is gone.
  // The most misses you can survive is shields - 1, so hp + shields - 1 questions is exactly enough.
  // Match puzzles are slow under a timer, so the boss uses the other challenge types.
  // Sampled once per fight (useState initializer), so a re-render never reshuffles.
  const [questions] = useState(() => sample(pool.filter((c) => c.type !== 'match'), boss.hp + boss.shields - 1))
  const [step, setStep] = useState(0)
  const [hits, setHits] = useState(0)
  const [shields, setShields] = useState(boss.shields)
  const [left, setLeft] = useState(boss.seconds)
  const [fb, setFb] = useState<{ ok: boolean; quip: string } | null>(null)
  const [hurt, setHurt] = useState(false)

  useEffect(() => {
    if (left <= 0) {
      onLose()
      return
    }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  const c = questions[step]
  const answer = (ok: boolean) => {
    if (fb) return
    if (ok) {
      setHits((h) => h + 1)
      setHurt(true)
      setTimeout(() => setHurt(false), 500)
    } else setShields((s) => s - 1)
    setFb({ ok, quip: pick(ok ? RIGHT : WRONG) })
  }
  const next = () => {
    setFb(null)
    if (hits >= boss.hp) return onWin(Math.round((hits / (step + 1)) * 100))
    if (shields <= 0 || step + 1 >= questions.length) return onLose()
    setStep((s) => s + 1)
  }

  const hpPct = ((boss.hp - hits) / boss.hp) * 100
  return (
    <Shell
      onExit={onExit}
      right={<span className={`text-sm ${left < 60 ? 'text-ember' : 'text-volt'}`}>{fmt(left * 1000)}</span>}
    >
      <div className="mb-4 rounded-2xl border-2 border-ember/50 bg-[#16020a] p-3">
        <div className="flex items-center gap-3">
          <NullFace size={56} hurt={hurt} />
          <div className="flex-1">
            <div className="font-display text-sm tracking-widest text-ember">{boss.name.toUpperCase()}</div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-black">
              <div className="h-full bg-ember transition-all duration-500" style={{ width: `${hpPct}%` }} />
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-white/50">
              <span>
                {boss.hp - hits} hits left
              </span>
              <span className="flex items-center gap-0.5">
                shields{' '}
                {Array.from({ length: boss.shields }, (_, i) => (
                  <Heart key={i} full={i < shields} />
                ))}
              </span>
            </div>
          </div>
        </div>
      </div>
      <div className={`flex flex-1 flex-col ${fb ? 'pb-72' : ''}`}>
        <div className="mb-1 text-xs tracking-[0.25em] text-pink">
          {TYPE_LABEL[c.type].toUpperCase()} · {step + 1}/{questions.length}
        </div>
        <h2 className="mb-5 text-xl leading-snug">{c.prompt}</h2>
        <ChallengeView key={step} c={c} locked={!!fb} onDone={answer} />
      </div>
      {fb && (
        <Feedback
          ok={fb.ok}
          quip={fb.ok ? 'Direct hit!' : shields <= 0 ? 'Firewall down.' : fb.quip}
          answer={fb.ok ? undefined : answerText(c)}
          explain={c.explain}
          onNext={next}
          nextLabel={fb.ok && hits >= boss.hp ? 'Finish it' : !fb.ok && shields <= 0 ? 'Retreat' : 'Continue'}
        />
      )}
    </Shell>
  )
}
