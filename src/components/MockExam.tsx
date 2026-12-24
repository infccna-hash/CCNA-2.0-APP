import { useCallback, useEffect, useRef, useState } from 'react'
import {
  type Answer,
  DOMAIN_FLOOR,
  EXAM_MODES,
  type ExamModeId,
  type ExamSession,
  READY,
  type Report,
  type Verdict,
  belowFloor,
  clock,
  deadline,
  givenText,
  loadExam,
  modeOf,
  msLeft,
  newExam,
  pct,
  report,
  reviewKeys,
  saveExam,
  toRecord,
} from '../game/exam'
import { cardOf } from '../game/review'
import { dirOf, getLang, t, tn } from '../i18n'
import { game, useGame } from '../game/store'
import { sfx } from '../game/sfx'
import { answerText } from './Challenges'
import { Byte } from './Characters'
import { ExamQuestion } from './ExamQuestion'
import { fx, useCountUp } from './Fx'
import { Shell } from './LessonPlayer'

const WARN_MS = 10 * 60_000 // the clock turns red for the last 10 minutes
const xpFor = (right: number) => Math.round(right / 2) // a perfect full exam pays 50, like a boss

/** Timed mock exam: all five domains in the official weights, no feedback until the end. */
export function MockExam({ onBack, onPractice }: { onBack: () => void; onPractice: (lessonId: string) => void }) {
  const [session, setSession] = useState<ExamSession | null>(loadExam)
  const [view, setView] = useState<'lobby' | 'run' | 'report'>('lobby')
  const [fresh, setFresh] = useState(false) // report opened by finishing, not from the lobby
  const ended = useRef(0) // startedAt of the exam already marked, so it can never count twice

  const finish = useCallback((s: ExamSession) => {
    if (s.finishedAt || ended.current === s.startedAt) return
    ended.current = s.startedAt
    const done = { ...s, finishedAt: Math.min(Date.now(), deadline(s)) }
    const r = report(done)
    saveExam(done)
    game.recordExam(toRecord(done, r), reviewKeys(done, r))
    if (r.right > 0) {
      game.track('correct', r.right)
      game.finish({ xp: xpFor(r.right), accuracy: 0 })
    }
    if (r.verdict === 'ready' || r.verdict === 'confirm') fx.confetti()
    sfx.play(r.verdict === 'not-yet' ? 'combo' : 'win')
    setSession(done)
    setFresh(true)
    setView('report')
    scrollTo(0, 0)
  }, [])

  // The clock runs whether or not the exam is on screen.
  const running = !!session && !session.finishedAt
  const [, tick] = useState(0)
  useEffect(() => {
    if (!running) return
    const check = () => {
      if (msLeft(session) <= 0) finish(session)
      else tick((n) => n + 1)
    }
    check()
    const timer = setInterval(check, 1000)
    return () => clearInterval(timer)
  }, [running, session, finish])

  const start = (mode: ExamModeId) => {
    const s = newExam(mode, session?.keys)
    saveExam(s)
    setSession(s)
    setView('run')
    sfx.play('combo')
    scrollTo(0, 0)
  }

  const answer = (a: Answer) => {
    if (!running) return
    const s = { ...session, answers: [...session.answers, a] }
    if (s.answers.length >= s.keys.length) return finish(s)
    saveExam(s)
    setSession(s)
    scrollTo(0, 0)
  }

  if (view === 'run' && running)
    return <Question key={session.answers.length} session={session} onAnswer={answer} onExit={() => setView('lobby')} />
  if (view === 'report' && session?.finishedAt)
    return <ReportView session={session} fresh={fresh} onBack={onBack} onAgain={() => setView('lobby')} onPractice={onPractice} />
  return (
    <Lobby
      session={session}
      onBack={onBack}
      onStart={start}
      onResume={() => setView('run')}
      onEnd={() => running && finish(session)}
      onReport={() => {
        setFresh(false)
        setView('report')
      }}
    />
  )
}

function Lobby({
  session,
  onBack,
  onStart,
  onResume,
  onEnd,
  onReport,
}: {
  session: ExamSession | null
  onBack: () => void
  onStart: (m: ExamModeId) => void
  onResume: () => void
  onEnd: () => void
  onReport: () => void
}) {
  const s = useGame()
  const running = session && !session.finishedAt
  const recent = s.exams.slice(-5).reverse()
  return (
    <Shell onExit={onBack}>
      <div className="mb-5 flex items-center gap-3">
        <span className="anim-bob">
          <Byte size={52} />
        </span>
        <div>
          <h1 className="glitch-text font-display text-2xl text-cyan glow-cyan" data-text={t('MOCK EXAM')}>
            {t('MOCK EXAM')}
          </h1>
          <p className="text-sm text-white/60">{t('All five domains, mixed in the official weights. Find out if you are ready.')}</p>
        </div>
      </div>

      {running ? (
        <div className="rounded-2xl border-2 border-volt/60 bg-volt/10 p-4">
          <div className="font-display text-volt">{t('{exam} in progress', { exam: modeOf(session.mode).name })}</div>
          <p className="mt-1 text-sm text-white/70">
            {t('Question {n} of {total} · {time} left. The clock keeps running.', {
              n: session.answers.length + 1,
              total: session.keys.length,
              time: clock(msLeft(session)),
            })}
          </p>
          <button className="neon-btn mt-4 w-full bg-volt text-void" onClick={onResume}>
            {t('Resume')}
          </button>
          <TwoTap
            className="mt-3 w-full text-sm underline"
            label={t('End it and mark it now')}
            confirm={t('Tap again: the {n} left count as wrong', { n: session.keys.length - session.answers.length })}
            onConfirm={onEnd}
          />
        </div>
      ) : (
        <>
          <ul className="mb-5 grid gap-1.5 text-sm text-white/70">
            <li>▸ {t('One clock for the whole exam. It keeps running if you leave.')}</li>
            <li>▸ {t('No going back to a question once you confirm it.')}</li>
            <li>▸ {t('No feedback until the end. Misses go to Weak spots.')}</li>
            <li>▸ {t('No hearts at stake.')}</li>
          </ul>
          <div className="grid gap-3">
            {EXAM_MODES.map((m) => (
              <button key={m.id} className="chip flex items-center justify-between gap-3 text-start hover:border-cyan" onClick={() => onStart(m.id)}>
                <span>
                  <span className="block font-display text-cyan">{m.name}</span>
                  <span className="text-sm text-white/60">
                    {t('{n} questions', { n: m.questions })}
                    {m.id === 'full' && ` · ${t('same time as the real exam')}`}
                  </span>
                </span>
                <span className="shrink-0 font-display text-white/80">{t('{n} min', { n: m.minutes })}</span>
              </button>
            ))}
          </div>
          {session && (
            <button className="neon-btn mt-4 w-full border-2 border-edge bg-transparent text-sm text-white/70" onClick={onReport}>
              {t('See last report')}
            </button>
          )}
        </>
      )}

      {recent.length > 0 && (
        <div className="mt-6">
          <Heading>{t('YOUR EXAMS')}</Heading>
          <div className="grid gap-2">
            {recent.map((e) => {
              const p = pct(e)
              return (
                <div key={e.at} className="flex items-center gap-3 rounded-lg border border-edge bg-panel/60 px-3 py-2 text-sm">
                  <span className="flex-1">
                    {modeOf(e.mode).name} <span className="text-xs text-white/40">{new Date(e.at).toLocaleDateString(getLang())}</span>
                  </span>
                  <span className="text-xs text-white/50">
                    {e.right}/{e.total}
                  </span>
                  <span className={`w-12 text-end font-display ${tone(p)}`}>{p}%</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </Shell>
  )
}

function Question({ session, onAnswer, onExit }: { session: ExamSession; onAnswer: (a: Answer) => void; onExit: () => void }) {
  const [draft, setDraft] = useState<Answer>(null)
  const i = session.answers.length
  const { c } = cardOf(session.keys[i])!
  const left = msLeft(session)
  const last = i === session.keys.length - 1
  return (
    <Shell
      onExit={onExit}
      progress={i / session.keys.length}
      right={
        <span role="timer" className={`font-display text-sm tabular-nums ${left <= WARN_MS ? 'text-ember' : 'text-volt'}`}>
          {clock(left)}
        </span>
      }
    >
      <div className="anim-slide flex flex-1 flex-col">
        <div className="mb-1 text-xs tracking-[0.2em] text-cyan">
          {t('QUESTION {n} OF {total}', { n: i + 1, total: session.keys.length })}
        </div>
        <h2 className="mb-5 text-xl leading-snug">{c.prompt}</h2>
        <div className="flex-1">
          <ExamQuestion c={c} session={session} index={i} value={draft} onChange={setDraft} onSubmit={() => onAnswer(draft)} />
        </div>
        <button className="neon-btn mt-6 w-full bg-cyan text-void" disabled={draft === null} onClick={() => onAnswer(draft)}>
          {last ? t('Confirm and finish') : t('Confirm')}
        </button>
        <TwoTap className="mt-3 w-full text-sm underline" label={t('Skip')} confirm={t('Tap again to skip. It counts as wrong')} onConfirm={() => onAnswer(null)} />
      </div>
    </Shell>
  )
}

const VERDICTS: Record<Verdict, { title: string; text: (r: Report) => string }> = {
  ready: { title: t('EXAM READY'), text: () => t('Strong in every domain. Do it once more on another day, then book the real one.') },
  confirm: { title: t('LOOKING STRONG'), text: () => t('20 questions are too few to be sure. Take the full exam to confirm it.') },
  gap: {
    title: t('ONE STEP AWAY'),
    text: (r) => t('Your total is there. Still under {n}%: {domains}. Close that gap first.', { n: DOMAIN_FLOOR, domains: weakDomains(r) }),
  },
  close: { title: t('ALMOST THERE'), text: () => t('Aim for {n}%. Train the topics below, then try again.', { n: READY }) },
  'not-yet': { title: t('NOT READY YET'), text: () => t('Now you know where to train. Start with the topics below.') },
}
const weakDomains = (r: Report) =>
  r.domains
    .filter(belowFloor)
    .map((x) => x.d.domain)
    .join(' · ')

const tone = (p: number) => (p >= READY ? 'text-acid' : p >= DOMAIN_FLOOR ? 'text-volt' : 'text-ember')

function ReportView({
  session,
  fresh,
  onBack,
  onAgain,
  onPractice,
}: {
  session: ExamSession
  fresh: boolean
  onBack: () => void
  onAgain: () => void
  onPractice: (lessonId: string) => void
}) {
  const save = useGame()
  const [r] = useState(() => report(session))
  const shown = useCountUp(r.readiness)
  const v = VERDICTS[r.verdict]
  const unreached = r.total - r.reached
  const added = reviewKeys(session, r).length
  return (
    <Shell onExit={onBack}>
      <div className="text-center">
        <div className="text-xs tracking-[0.3em] text-white/40">{t('READINESS SCORE')}</div>
        <div className={`font-display text-7xl ${tone(r.readiness)}`}>{shown}%</div>
        <div className={`mt-1 font-display text-xl ${tone(r.readiness)}`}>{v.title}</div>
        <p className="mx-auto mt-2 max-w-sm text-sm text-white/70">{v.text(r)}</p>
        <p className="mt-2 text-sm text-white/50">
          {t('{n} of {total} right in {time}', { n: r.right, total: r.total, time: clock(session.finishedAt! - session.startedAt) })}
          {unreached > 0 && ` · ${t('{n} not reached', { n: unreached })}`}
          {fresh && r.right > 0 && <> · <bdi dir="ltr">+{xpFor(r.right)} XP</bdi></>}
        </p>
      </div>

      <div className="mt-6">
        <Heading>{t('BY DOMAIN')}</Heading>
        <div className="grid gap-3">
          {r.domains.map((x) => (
            <div key={x.d.id}>
              <div className="mb-1 flex justify-between gap-3 text-sm">
                <span>{x.d.domain}</span>
                <span className={`shrink-0 ${tone(pct(x))}`}>
                  {x.right}/{x.total} · {pct(x)}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-edge">
                <div className="h-full rounded-full" style={{ width: `${pct(x)}%`, background: x.d.color }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {r.weakest.length > 0 && (
        <div className="mt-6">
          <Heading>{t('WEAKEST TOPICS')}</Heading>
          <div className="grid gap-2">
            {r.weakest.slice(0, 5).map((m) => (
              <div key={m.lesson.id} className="flex items-center justify-between gap-3 rounded-lg border border-edge bg-panel/60 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block">{m.lesson.teach.title}</span>
                  <span className="text-xs text-white/50">
                    <span style={{ color: m.d.color }}>{m.lesson.icon}</span> {m.lesson.title} · {t('{n} of {total} missed', { n: m.total - m.right, total: m.total })}
                  </span>
                </span>
                {save.completed[m.lesson.id] ? (
                  <button className="shrink-0 rounded-lg border border-cyan px-3 py-1.5 text-xs text-cyan" onClick={() => onPractice(m.lesson.id)}>
                    {t('Practice')}
                  </button>
                ) : (
                  <span className="shrink-0 text-xs text-white/40">{t('Not cleared yet')}</span>
                )}
              </div>
            ))}
          </div>
          {added > 0 && (
            <p className="mt-2 text-xs text-white/50">
              {tn(added, '{n} missed question went to Weak spots.', '{n} missed questions went to Weak spots.')}
            </p>
          )}
        </div>
      )}

      {r.reached > 0 && r.missed.some((i) => i < r.reached) && (
        <details className="mt-6 rounded-xl border border-edge bg-black/30 p-3">
          <summary className="cursor-pointer font-display text-sm text-white/80">{t('Review my mistakes ({n})', { n: added })}</summary>
          <div className="mt-3 grid gap-4">
            {r.missed
              .filter((i) => i < r.reached)
              .map((i) => {
                const { c } = cardOf(session.keys[i])!
                return (
                  <div key={i} className="border-t border-edge pt-3 text-sm">
                    <p>
                      <span className="text-white/40">{i + 1}.</span> {c.prompt}
                    </p>
                    {c.type === 'fill' && (
                      <p dir={dirOf(c.before + c.after)} className="mt-1 whitespace-pre-wrap text-white/60">
                        {c.before} ____ {c.after}
                      </p>
                    )}
                    <p className="mt-1 text-ember">{t('You:')} {givenText(c, session.answers[i])}</p>
                    <p className="text-acid">{t('Answer:')} {answerText(c)}</p>
                    <p className="mt-1 text-white/60">{c.explain}</p>
                  </div>
                )
              })}
          </div>
        </details>
      )}

      <p className="mt-6 text-xs text-white/40">
        {t(
          'Cisco does not publish the pass mark or the number of questions. {ready}% overall with {floor}% in every domain is our own target. The questions come from the missions, so the real exam will word things differently.',
          { ready: READY, floor: DOMAIN_FLOOR },
        )}
      </p>
      <div className="mt-5 grid gap-3">
        <button className="neon-btn bg-cyan text-void" onClick={onBack}>
          {t('Back to map')}
        </button>
        <button className="neon-btn border-2 border-edge bg-transparent text-white/70" onClick={onAgain}>
          {t('Another exam')}
        </button>
      </div>
    </Shell>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return <div className="mb-2 text-[11px] tracking-[0.25em] text-white/40">{children}</div>
}

/** A button for steps that cannot be undone: the first tap only asks. */
function TwoTap({ label, confirm, onConfirm, className }: { label: string; confirm: string; onConfirm: () => void; className: string }) {
  const [armed, setArmed] = useState(false)
  return (
    <button
      className={`${className} ${armed ? 'text-ember' : 'text-white/40 hover:text-white/70'}`}
      onClick={() => (armed ? onConfirm() : setArmed(true))}
      onBlur={() => setArmed(false)}
    >
      {armed ? confirm : label}
    </button>
  )
}
