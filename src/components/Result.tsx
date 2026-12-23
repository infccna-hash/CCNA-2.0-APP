import { t, tn } from '../i18n'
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
  hintLabel = t('HINTS'),
  outOf,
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
  outOf?: number // most hints there are, when there is a limit
  onNext: () => void
}) {
  const s = useGame()
  const rank = rankFor(s.xp)
  const xpShown = useCountUp(xp)
  const accShown = useCountUp(accuracy)
  useEffect(() => {
    fx.confetti()
    sfx.play(rankUp ? 'rankup' : 'win')
    if (rankUp) setTimeout(() => fx.confetti(['var(--color-pink)', 'var(--color-volt)']), 700)
  }, [rankUp])
  return (
    <div className="mx-auto flex min-h-full max-w-sm flex-col items-center justify-center gap-6 p-6 text-center">
      <span className="anim-hop">
        <Byte size={96} mood="happy" />
      </span>
      <div>
        <div className="text-xs tracking-[0.4em] text-white/40">{t('HACK COMPLETE')}</div>
        <h1 className="font-display text-3xl text-acid">{title}</h1>
      </div>
      <div className="grid w-full grid-cols-3 gap-3">
        <Stat label={t('XP')} value={`+${xpShown}`} color="text-cyan" />
        {hints === undefined ? (
          <Stat label={t('ACCURACY')} value={`${accShown}%`} color={accuracy === 100 ? 'text-volt glow-volt' : 'text-acid'} />
        ) : (
          <Stat label={hintLabel} value={outOf ? `${hints}/${outOf}` : String(hints)} color={hints === 0 ? 'text-volt glow-volt' : 'text-acid'} />
        )}
        <Stat label={t('UPLINK')} value={t('{n}d', { n: streak })} color="text-volt" />
      </div>
      {streak > streakBefore && (
        <p className="anim-pop text-volt glow-volt">
          ϟ {streakBefore === 0 ? t('Uplink started. Come back tomorrow to keep it alive.') : tn(streak, 'Uplink extended to {n} day', 'Uplink extended to {n} days')}
        </p>
      )}
      {rankUp && (
        <p className="anim-combo font-display text-xl text-pink glow-pink">{t('RANK UP: {rank}', { rank: rank.name.toUpperCase() })}</p>
      )}
      {extra && <p className="text-sm text-acid">{extra}</p>}
      <button className="neon-btn w-full bg-acid text-void" onClick={onNext}>
        {t('Continue')}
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
