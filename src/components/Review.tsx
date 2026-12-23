import { t, tn } from '../i18n'
import { useState } from 'react'
import { districts } from '../content'
import { cardOf, deckSize, dueCards, weakestMissions } from '../game/review'
import { addDays, game, REVIEW_DAYS, today, useGame } from '../game/store'
import { RIGHT, WRONG, pick } from '../game/quips'
import { sfx } from '../game/sfx'
import { Byte } from './Characters'
import { ChallengeView, TYPE_LABEL, answerText } from './Challenges'
import { Feedback } from './Feedback'
import { fx } from './Fx'
import { Shell } from './LessonPlayer'

export const SESSION = 15
const BOX_NAMES = [t('New'), t('1 day'), t('3 days'), t('1 week'), t('16 days'), t('5 weeks')]

/** Weak-spot review: every question you missed comes back on a spaced schedule until you know it. */
export function Review({ onBack, onFinish }: { onBack: () => void; onFinish: (r: { right: number; total: number }) => void }) {
  const s = useGame()
  const [run, setRun] = useState<string[] | null>(null)
  if (run) return <Session keys={run} onExit={onBack} onFinish={onFinish} />

  const due = dueCards(s)
  const size = deckSize(s)
  const weak = weakestMissions(s)
  const boxes = BOX_NAMES.map((_, b) => Object.values(s.review).filter((c) => c.box === b).length)
  const next = Object.values(s.review)
    .map((c) => c.due)
    .filter((d) => d > today())
    .sort()[0]
  const max = Math.max(1, ...boxes)

  return (
    <Shell onExit={onBack}>
      <div className="mb-5 flex items-center gap-3">
        <span className="anim-bob">
          <Byte size={52} mood={due.length ? 'idle' : 'happy'} />
        </span>
        <div>
          <h1 className="glitch-text font-display text-2xl text-pink glow-pink" data-text={t('WEAK SPOTS')}>
            {t('WEAK SPOTS')}
          </h1>
          <p className="text-sm text-white/60">{t('Every question you miss lands here and comes back until it sticks: tomorrow, then 3 days, a week, 16 days, 5 weeks.')}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border-2 border-pink/50 bg-pink/10 p-3 text-center">
          <div className="font-display text-3xl text-pink">{due.length}</div>
          <div className="text-xs text-white/60">{t('due now')}</div>
        </div>
        <div className="rounded-xl border-2 border-edge bg-panel/70 p-3 text-center">
          <div className="font-display text-3xl text-white/80">{size}</div>
          <div className="text-xs text-white/60">{t('in the deck')}</div>
        </div>
      </div>

      {size > 0 && (
        <div className="mt-4 rounded-xl border border-edge bg-black/30 p-3">
          <div className="mb-2 text-[11px] tracking-[0.25em] text-white/40">{t('MEMORY STRENGTH')}</div>
          <div className="flex h-20 items-end gap-2">
            {boxes.map((n, b) => (
              <div key={b} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] text-white/60">{n}</span>
                <div
                  className="w-full rounded-t transition-all duration-500"
                  style={{ height: `${(n / max) * 48 + 2}px`, background: `color-mix(in srgb, var(--color-pink) ${100 - b * 16}%, var(--color-acid))` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-2">
            {BOX_NAMES.map((name) => (
              <span key={name} className="flex-1 text-center text-[9px] leading-tight text-white/40">
                {name}
              </span>
            ))}
          </div>
        </div>
      )}

      {weak.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 text-[11px] tracking-[0.25em] text-white/40">{t('WEAKEST MISSIONS')}</div>
          <div className="grid gap-2">
            {weak.map(({ lesson, misses }) => {
              const d = districts.find((x) => x.lessons.includes(lesson))!
              return (
                <div key={lesson.id} className="flex items-center justify-between rounded-lg border border-edge bg-panel/60 px-3 py-2 text-sm">
                  <span>
                    <span style={{ color: d.color }}>{lesson.icon}</span> {lesson.title}
                  </span>
                  <span className="text-xs text-ember">{tn(misses, '{n} miss', '{n} misses')}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex-1" />
      <div className="mt-6">
        {due.length > 0 ? (
          <button
            className="neon-btn w-full bg-pink text-void"
            onClick={() => {
              sfx.play('combo')
              setRun(due.slice(0, SESSION))
            }}
          >
            {tn(Math.min(SESSION, due.length), 'Review {n} card', 'Review {n} cards')}
          </button>
        ) : (
          <p className="rounded-xl border border-acid/40 bg-acid/10 p-3 text-center text-sm text-acid">
            {size === 0
              ? t('Deck empty. Miss a question in a mission or boss fight and it shows up here.')
              : next === addDays(today(), 1)
                ? t('All caught up. Next card due tomorrow.')
                : t('All caught up. Next card due {date}.', { date: next })}
          </p>
        )}
      </div>
    </Shell>
  )
}

function Session({ keys, onExit, onFinish }: { keys: string[]; onExit: () => void; onFinish: (r: { right: number; total: number }) => void }) {
  const [queue, setQueue] = useState(keys)
  const [step, setStep] = useState(0)
  const [right, setRight] = useState(0) // first-try correct
  const [retry] = useState(() => new Set<string>())
  const [fb, setFb] = useState<{ ok: boolean; quip: string } | null>(null)
  const key = queue[step]
  const card = cardOf(key)!
  const c = card.c
  const isRetry = step >= keys.length
  const d = districts.find((x) => x.id === card.districtId)!

  const answer = (ok: boolean) => {
    if (fb) return
    if (!isRetry) game.reviewAnswer(key, ok) // only the first answer moves the schedule
    if (ok) {
      if (!isRetry) setRight((n) => n + 1)
      sfx.play('correct')
      fx.burst('var(--color-acid)')
      fx.buzz(10)
      game.track('correct')
    } else {
      sfx.play('wrong')
      fx.buzz([20, 40, 20])
      fx.shake()
      if (!retry.has(key)) {
        retry.add(key)
        setQueue((q) => [...q, key]) // one more try at the end of the session, for practice
      }
    }
    setFb({ ok, quip: pick(ok ? RIGHT : WRONG) })
  }

  const next = () => {
    setFb(null)
    if (step + 1 >= queue.length) onFinish({ right, total: keys.length })
    else setStep(step + 1)
  }

  const box = game.get().review[key]?.box
  return (
    <Shell onExit={onExit} progress={Math.min(1, step / keys.length)} right={<span className="text-xs text-pink">{t('REVIEW')}</span>}>
      <div className={`flex flex-1 flex-col ${fb ? 'pb-72' : ''}`}>
        <div key={step} className="anim-slide flex flex-1 flex-col">
          <div className="mb-1 flex flex-wrap items-center gap-x-2 text-xs tracking-[0.2em]">
            <span className="text-pink">{TYPE_LABEL[c.type].toUpperCase()}</span>
            <span style={{ color: d.color }}>· {card.lesson.title}</span>
            {isRetry && <span className="text-ember">· {t('ONE MORE TRY')}</span>}
          </div>
          <h2 className="mb-5 text-xl leading-snug">{c.prompt}</h2>
          <ChallengeView c={c} locked={!!fb} onDone={answer} />
        </div>
      </div>
      {fb && (
        <Feedback
          ok={fb.ok}
          quip={
            isRetry
              ? fb.quip
              : fb.ok
                ? box === undefined
                  ? t('Mastered. This one leaves the deck.')
                  : tn(REVIEW_DAYS[box - 1], 'Stronger: back in {n} day.', 'Stronger: back in {n} days.')
                : t('Back to box 1: see you tomorrow.')
          }
          answer={fb.ok ? undefined : answerText(c)}
          explain={c.explain}
          onNext={next}
        />
      )}
    </Shell>
  )
}
