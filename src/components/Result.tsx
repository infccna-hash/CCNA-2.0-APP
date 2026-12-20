import { rankFor, useGame } from '../game/store'
import { useEffect } from 'react'
import { Byte } from './Characters'
import { fx, useCountUp } from './Fx'
import { sfx } from '../game/sfx'

export function Result({
  title,
  xp,
  accuracy,
  streak,
  streakBefore,
  rankUp,
  extra,
  hints,
  hintLabel = 'HINTS',
  onNext,
}: {
  title: string
  xp: number
  accuracy: number
  streak: number
  streakBefore: number
  rankUp: boolean
  extra?: string
  hints?: number // labs: show hints used instead of accuracy
  hintLabel?: string
  onNext: () => void
}) {
  const s = useGame()
  const rank = rankFor(s.xp)
  const xpShown = useCountUp(xp)
  const accShown = useCountUp(accuracy)
  useEffect(() => {
    fx.confetti()
    sfx.play(rankUp ? 'rankup' : 'win')
    if (rankUp) setTimeout(() => fx.confetti(['#ff2bd6', '#f5ff00']), 700)
  }, [rankUp])
  return (
    <div className="mx-auto flex min-h-full max-w-sm flex-col items-center justify-center gap-6 p-6 text-center">
      <span className="anim-hop">
        <Byte size={96} mood="happy" />
      </span>
      <div>
        <div className="text-xs tracking-[0.4em] text-white/40">HACK COMPLETE</div>
        <h1 className="font-display text-3xl text-acid">{title}</h1>
      </div>
      <div className="grid w-full grid-cols-3 gap-3">
        <Stat label="XP" value={`+${xpShown}`} color="text-cyan" />
        {hints === undefined ? (
          <Stat label="ACCURACY" value={`${accShown}%`} color={accuracy === 100 ? 'text-volt glow-volt' : 'text-acid'} />
        ) : (
          <Stat label={hintLabel} value={hintLabel === 'HINTS' ? `${hints}/3` : String(hints)} color={hints === 0 ? 'text-volt glow-volt' : 'text-acid'} />
        )}
        <Stat label="UPLINK" value={`${streak}d`} color="text-volt" />
      </div>
      {streak > streakBefore && (
        <p className="anim-pop text-volt glow-volt">
          ϟ {streakBefore === 0 ? 'Uplink started. Come back tomorrow to keep it alive.' : `Uplink extended to ${streak} ${streak === 1 ? 'day' : 'days'}`}
        </p>
      )}
      {rankUp && (
        <p className="anim-combo font-display text-xl text-pink glow-pink">RANK UP: {rank.name.toUpperCase()}</p>
      )}
      {extra && <p className="text-sm text-acid">{extra}</p>}
      <button className="neon-btn w-full bg-acid text-void" onClick={onNext}>
        Continue
      </button>
    </div>
  )
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="anim-pop rounded-2xl border-2 border-edge bg-panel p-3">
      <div className="text-[10px] tracking-widest text-white/40">{label}</div>
      <div className={`font-display text-xl ${color}`}>{value}</div>
    </div>
  )
}
