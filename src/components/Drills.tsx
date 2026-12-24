import { t } from '../i18n'
import { useRef, useState } from 'react'
import { DECKS, dealBoard, type Deck, type Fact } from '../game/drills'
import { game, rankFor, useGame } from '../game/store'
import { sfx } from '../game/sfx'
import { fx, useCountUp } from './Fx'
import { Shell } from './LessonPlayer'
import { MatchRun, PENALTY, SECONDS, type RunResult } from './MatchRun'

/** Speed Drills: pick a table to memorize, study it, then match it against the clock. */
export function Drills({ onBack }: { onBack: () => void }) {
  const save = useGame()
  const [deck, setDeck] = useState<Deck | null>(null)

  if (deck) return <Drill key={deck.id} deck={deck} onBack={() => setDeck(null)} />

  return (
    <Shell onExit={onBack}>
      <h1 className="glitch-text text-center font-display text-3xl text-volt glow-volt" data-text={t('SPEED DRILLS')}>
        {t('SPEED DRILLS')}
      </h1>
      <p className="mt-3 text-center text-white/70">{t('Tables you just have to know. {n} seconds each.', { n: SECONDS })}</p>
      <div className="mt-6 grid gap-3">
        {DECKS.map((d) => (
          <button key={d.id} onClick={() => setDeck(d)} className="chip flex items-center justify-between gap-3 text-start">
            <span>
              <span className="block font-display text-base text-volt">{d.title}</span>
              <span className="block text-sm text-white/60">{d.about}</span>
            </span>
            <span className="shrink-0 text-center text-xs text-white/50">
              {t('Best')}
              <span className="block font-display text-xl text-white">{save.drillBest[d.id] ?? 0}</span>
            </span>
          </button>
        ))}
      </div>
    </Shell>
  )
}

function Drill({ deck, onBack }: { deck: Deck; onBack: () => void }) {
  const save = useGame()
  const best = save.drillBest[deck.id] ?? 0
  const [phase, setPhase] = useState<'ready' | 'play' | 'over'>('ready')
  const [result, setResult] = useState<(RunResult & { best: boolean; xp: number }) | null>(null)
  const queue = useRef<number[]>([])

  const deal = (again: number[]) => {
    const b = dealBoard(deck, queue.current, again)
    queue.current = b.queue
    return { heads: deck.heads, left: b.left, right: b.right }
  }
  const start = () => {
    sfx.play('combo')
    setPhase('play')
  }

  if (phase === 'ready')
    return (
      <Shell onExit={onBack}>
        <div className="text-center">
          <h1 className="glitch-text font-display text-3xl text-volt glow-volt" data-text={deck.title.toUpperCase()}>
            {deck.title.toUpperCase()}
          </h1>
          <p className="mt-3 text-white/70">{deck.about}</p>
          <p className="mt-1 text-sm text-white/50">
            {t('{n} seconds. A wrong pair costs {penalty}s. Best:', { n: SECONDS, penalty: PENALTY })} <span className="text-volt">{best}</span>
          </p>
        </div>
        <button className="neon-btn my-5 bg-volt text-void" onClick={start}>
          {t('Start matching')}
        </button>
        <h2 className="mb-2 text-sm text-white/60">{t('Study sheet')}</h2>
        {deck.note && <p className="mb-3 text-sm text-white/70">{deck.note}</p>}
        <Sheet facts={deck.facts} />
      </Shell>
    )

  if (phase === 'play')
    return (
      <MatchRun
        first={() => {
          queue.current = [] // React may call this twice in development
          return deal([])
        }}
        next={(_, missed) => deal(missed)}
        text={(_, side, row) => (side === 0 ? deck.facts[row].ask : deck.facts[row].answer)}
        hint={(row) => deck.facts[row].hook}
        onExit={onBack}
        onOver={(r) => {
          const record = r.score > best
          const xp = Math.min(30, r.score)
          game.setDrillBest(deck.id, r.score)
          if (xp > 0) game.finish({ xp, accuracy: 0 })
          sfx.play(record ? 'rankup' : 'win')
          if (record) fx.confetti()
          setResult({ ...r, best: record, xp })
          setPhase('over')
        }}
      />
    )

  return (
    <Shell onExit={onBack}>
      <Over deck={deck} result={result!} rank={rankFor(save.xp).name} />
      <div className="mt-5 grid gap-3">
        <button className="neon-btn bg-volt text-void" onClick={start}>
          {t('Play again')}
        </button>
        <button className="neon-btn border-2 border-edge bg-transparent text-white/70" onClick={() => setPhase('ready')}>
          {t('Study sheet')}
        </button>
        <button className="neon-btn border-2 border-edge bg-transparent text-white/70" onClick={onBack}>
          {t('All drills')}
        </button>
      </div>
    </Shell>
  )
}

function Sheet({ facts }: { facts: Fact[] }) {
  return (
    <ul className="space-y-2">
      {facts.map((x) => (
        <li key={x.ask} className="rounded-xl border-2 border-edge bg-panel p-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-white">{x.ask}</span>
            <b dir="ltr" className="shrink-0 text-volt">{x.answer}</b>
          </div>
          <p className="mt-1 text-sm text-white/60">{x.hook}</p>
        </li>
      ))}
    </ul>
  )
}

function Over({ deck, result, rank }: { deck: Deck; result: RunResult & { best: boolean; xp: number }; rank: string }) {
  const shown = useCountUp(result.score)
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="font-display text-7xl text-volt glow-volt">{shown}</div>
      <p className="text-white/60">
        {t('pairs matched')} · <bdi dir="ltr">+{result.xp} XP</bdi> · {rank}
      </p>
      {result.best && <p className="anim-combo font-display text-pink glow-pink">{t('NEW BEST')}</p>}
      {result.missed.length > 0 ? (
        <div className="w-full text-start">
          <p className="mb-2 text-center text-sm text-white/60">{t('You mixed these up:')}</p>
          <Sheet facts={result.missed.map((i) => deck.facts[i])} />
        </div>
      ) : (
        result.score > 0 && <p className="text-acid">{t('No mix-ups.')}</p>
      )}
    </div>
  )
}
