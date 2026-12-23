import { dirOf, t } from '../i18n'
import { useState } from 'react'
import type { Lesson } from '../game/types'
import { keyOf } from '../game/review'
import { game, useGame } from '../game/store'
import { RIGHT, WRONG, pick } from '../game/quips'
import { ChallengeView, TYPE_LABEL, answerText } from './Challenges'
import { Byte, Portrait } from './Characters'
import { Feedback } from './Feedback'
import { Heart } from './Hud'
import { fx } from './Fx'
import { sfx } from '../game/sfx'

export interface LessonResult {
  total: number
  firstTry: number
  accuracy: number // 0..100, share answered right the first time
}

export function LessonPlayer({
  lesson,
  practice,
  onExit,
  onComplete,
  onFail,
}: {
  lesson: Lesson
  practice: boolean
  onExit: () => void
  onComplete: (r: LessonResult) => void
  onFail: () => void
}) {
  const save = useGame()
  const [phase, setPhase] = useState<'brief' | 'teach' | 'play'>('brief')
  const [queue, setQueue] = useState(() => lesson.challenges.map((_, i) => i))
  const [step, setStep] = useState(0) // position in queue; also the key that resets each challenge
  const [missed, setMissed] = useState<Set<number>>(new Set())
  const [cleared, setCleared] = useState(0)
  const [fb, setFb] = useState<{ ok: boolean; quip: string } | null>(null)
  const [combo, setCombo] = useState(0)

  const total = lesson.challenges.length
  const idx = queue[step]
  const c = lesson.challenges[idx]

  const answer = (ok: boolean) => {
    if (fb) return
    if (!ok) {
      const key = keyOf(c)
      if (key) game.markMiss(key) // into the weak-spot review deck
    }
    if (ok) {
      setCleared((n) => n + 1)
      const n = combo + 1
      setCombo(n)
      fx.burst('var(--color-acid)')
      fx.buzz(10)
      sfx.play(n >= 3 ? 'combo' : 'correct')
      game.track('correct')
      game.track('combo', n, 'max')
      if (n >= 3) fx.text(t('COMBO x{n}', { n }), 'var(--color-volt)', { x: innerWidth / 2, y: innerHeight * 0.3 }, true)
    } else {
      if (combo >= 2) fx.text(t('COMBO LOST'), 'var(--color-muted)', { x: innerWidth - 70, y: 110 })
      setCombo(0)
      fx.buzz([20, 40, 20])
      sfx.play('wrong')
      fx.shake()
      fx.flash('var(--color-ember)')
      setMissed((m) => new Set(m).add(idx))
      setQueue((q) => [...q, idx]) // corrupted node: comes back at the end
      if (!practice) game.loseHeart()
    }
    setFb({ ok, quip: pick(ok ? RIGHT : WRONG) })
  }

  const next = () => {
    const outOfHearts = !practice && !fb?.ok && game.get().hearts <= 0
    setFb(null)
    if (outOfHearts) return onFail()
    if (step + 1 >= queue.length) {
      const firstTry = total - missed.size
      return onComplete({ total, firstTry, accuracy: Math.round((firstTry / total) * 100) })
    }
    setStep((s) => s + 1)
  }

  if (phase === 'brief') {
    return (
      <Shell onExit={onExit}>
        <div className="flex flex-1 flex-col justify-center gap-5">
          <div className="text-center">
            <div className="text-xs tracking-[0.3em] text-white/40">{practice ? t('PRACTICE RUN') : t('MISSION')}</div>
            <h1 className="mt-1 font-display text-3xl text-cyan glow-cyan">{lesson.title}</h1>
          </div>
          <div className="anim-pop flex items-start gap-3 rounded-2xl border-2 border-edge bg-panel p-4">
            <Portrait speaker="mara" size={56} />
            <div>
              <div className="font-display text-xs tracking-widest text-pink">{t('MARA VOSS')}</div>
              <p className="mt-1 leading-relaxed">{lesson.briefing}</p>
            </div>
          </div>
          {practice && (
            <p className="text-center text-sm text-white/50">{t('Practice runs cost no hearts and repair one heart when you finish.')}</p>
          )}
        </div>
        <button className="neon-btn bg-cyan text-void" onClick={() => setPhase('teach')}>
          {t('Jack in')}
        </button>
      </Shell>
    )
  }

  if (phase === 'teach') {
    const shard = lesson.teach
    return (
      <Shell onExit={onExit}>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto">
          <div className="flex items-center gap-3">
            <Byte size={56} />
            <div>
              <div className="text-xs tracking-[0.3em] text-white/40">{t('DATA SHARD')}</div>
              <h2 className="font-display text-xl text-cyan">{shard.title}</h2>
            </div>
          </div>
          <ul className="grid gap-3">
            {shard.body.map((line, i) => (
              <li key={i} className="anim-pop rounded-xl border border-edge bg-panel/70 p-3 leading-relaxed" style={{ animationDelay: `${i * 80}ms` }}>
                {line}
              </li>
            ))}
          </ul>
          {shard.example && (
            <div dir={dirOf(shard.example)} className="rounded-xl border-2 border-acid/40 bg-black p-3 text-sm whitespace-pre-wrap text-acid">
              {shard.example}
            </div>
          )}
        </div>
        <button className="neon-btn mt-4 bg-cyan text-void" onClick={() => setPhase('play')}>
          {t('Start hack')}
        </button>
      </Shell>
    )
  }

  return (
    <Shell
      onExit={onExit}
      progress={cleared / total}
      right={
        practice ? (
          <span className="text-xs text-acid">{t('PRACTICE')}</span>
        ) : (
          <span key={save.hearts} className="anim-pop flex items-center gap-1 text-pink">
            <Heart full /> {save.hearts}
          </span>
        )
      }
    >
      <div className={`flex flex-1 flex-col ${fb ? 'pb-72' : ''}`}>
        <div key={step} className="anim-slide flex flex-1 flex-col">
          <div className="mb-1 flex items-center text-xs tracking-[0.25em] text-pink">
            {TYPE_LABEL[c.type].toUpperCase()}
            {missed.has(idx) && step >= total && <span className="ms-2 text-ember glitch">· {t('CORRUPTED NODE')}</span>}
            {combo >= 2 && (
              <span key={combo} className="anim-combo ms-auto rounded-full bg-volt px-2 py-0.5 font-display text-[10px] tracking-normal text-void">
                ϟ x{combo}
              </span>
            )}
          </div>
          <h2 className="mb-5 text-xl leading-snug">{c.prompt}</h2>
          <ChallengeView c={c} locked={!!fb} onDone={answer} />
        </div>
      </div>
      {fb && (
        <Feedback ok={fb.ok} quip={fb.quip} answer={fb.ok ? undefined : answerText(c)} explain={c.explain} onNext={next} />
      )}
    </Shell>
  )
}

export function Shell({
  children,
  onExit,
  progress,
  right,
}: {
  children: React.ReactNode
  onExit: () => void
  progress?: number
  right?: React.ReactNode
}) {
  return (
    <div className="mx-auto flex min-h-full max-w-lg flex-col px-5 pt-[max(env(safe-area-inset-top),1rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)]">
      <div className="mb-5 flex items-center gap-3">
        <button onClick={onExit} className="text-2xl leading-none text-white/50 hover:text-white" aria-label={t('Quit')}>
          ×
        </button>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-edge">
          {progress !== undefined && (
            <div
              className="bar-shine h-full rounded-full bg-gradient-to-r from-cyan to-acid shadow-[0_0_12px_var(--color-cyan)] transition-all duration-500"
              style={{ width: `${Math.max(4, progress * 100)}%` }}
            />
          )}
        </div>
        {right}
      </div>
      {children}
    </div>
  )
}
