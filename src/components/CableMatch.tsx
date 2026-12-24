import { t } from '../i18n'
import { useState } from 'react'
import { COPPER, COPPER_LENGTH, matchBoard, type Column } from '../game/ethernet'
import { game, rankFor, useGame } from '../game/store'
import { sfx } from '../game/sfx'
import { fx, useCountUp } from './Fx'
import { Shell } from './LessonPlayer'
import { MatchRun, PENALTY, SECONDS, type Board, type RunResult } from './MatchRun'

const COLUMN_NAMES: Record<Column, string> = {
  speed: t('Speed'),
  name: t('Common name'),
  ieee: t('IEEE standard'),
  informal: t('Informal name'),
}

type CableBoard = Board & { columns: [Column, Column] }

const deal = (n: number): CableBoard => {
  const b = matchBoard(n)
  return { ...b, heads: [COLUMN_NAMES[b.columns[0]], COLUMN_NAMES[b.columns[1]]] }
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
      <MatchRun
        first={() => deal(0)}
        next={deal}
        text={(b, side, row) => COPPER[row][b.columns[side]]}
        hint={() => t('Slow to fast: {trick}', { trick: 'I, U, ABducted AN alien' })}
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
        {t('pairs matched')} · <bdi dir="ltr">+{result.xp} XP</bdi> · {rank}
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
