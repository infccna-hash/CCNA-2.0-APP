import { t } from '../i18n'
import { useEffect, useState } from 'react'
import { MAX_HEARTS, game, liveStreak, msToNextHeart, rankFor, useGame } from '../game/store'
import { ink } from '../game/theme'

export function Heart({ full }: { full: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        d="M12 2 L21 6 V12 C21 17 17 21 12 22 C7 21 3 17 3 12 V6 Z"
        fill={full ? 'var(--color-pink)' : 'none'}
        stroke={full ? 'var(--color-pink)' : ink(20)}
        strokeWidth="2"
      />
    </svg>
  )
}

export function fmt(ms: number) {
  const s = Math.ceil(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Re-renders every second and refills hearts over time. */
export function useClock() {
  const [, setN] = useState(0)
  useEffect(() => {
    const t = setInterval(() => {
      game.tick()
      setN((n) => n + 1)
    }, 1000)
    return () => clearInterval(t)
  }, [])
}

export function Hud() {
  const s = useGame()
  useClock()
  const rank = rankFor(s.xp)
  const streak = liveStreak(s)
  const pct = rank.next ? ((s.xp - rank.xp) / (rank.next.xp - rank.xp)) * 100 : 100
  return (
    <header className="sticky top-0 z-20 border-b border-edge bg-void/85 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-3 backdrop-blur">
      <div className="flex items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-1.5" title={t('Uplink streak')}>
          <span className={streak > 0 ? 'text-volt glow-volt' : 'text-white/30'}>ϟ</span>
          <span className={streak > 0 ? 'text-volt' : 'text-white/40'}>{t('{n}d', { n: streak })}</span>
        </div>
        <div className="flex items-center gap-1" title={t('Firewall hearts')}>
          {Array.from({ length: MAX_HEARTS }, (_, i) => (
            <Heart key={i} full={i < s.hearts} />
          ))}
          {s.hearts < MAX_HEARTS && <span className="ms-1 text-xs text-white/40">{t('+1 in {time}', { time: fmt(msToNextHeart(s)) })}</span>}
        </div>
        <div className="flex items-center gap-3">
          <bdi dir="ltr" className="text-cyan">{s.xp} XP</bdi>
          <button
            onClick={() => game.toggleMute()}
            className="grid h-8 w-8 place-items-center rounded-full border border-edge text-white/70"
            aria-label={s.muted ? t('Turn sound on') : t('Turn sound off')}
            title={s.muted ? t('Sound off') : t('Sound on')}
          >
            {s.muted ? '🔇' : '🔊'}
          </button>
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs">
        <span className="font-display tracking-wider text-pink">{rank.name.toUpperCase()}</span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-edge">
          <div className="h-full bg-gradient-to-r rtl:bg-gradient-to-l from-pink to-cyan" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-white/40">{rank.next ? t('{xp} to {rank}', { xp: rank.next.xp - s.xp, rank: rank.next.name }) : t('MAX')}</span>
      </div>
    </header>
  )
}
