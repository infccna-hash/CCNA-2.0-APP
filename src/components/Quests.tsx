import { t } from '../i18n'
import { useEffect } from 'react'
import { isClaimed, pickQuests, progressOf, todaysQuests } from '../game/quests'
import { sfx } from '../game/sfx'
import { game, today, useGame } from '../game/store'
import { fx } from './Fx'

/** Today's three quests, with progress bars and a claim button. */
export function Quests() {
  const s = useGame()
  const quests = todaysQuests(s)
  useEffect(() => {
    if (s.daily.date !== today() || !s.daily.picks?.length) game.setDailyPicks(pickQuests(s).map((q) => q.id))
  }, [s])
  return (
    <section className="mt-6 rounded-2xl border-2 border-edge bg-panel/80 p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-sm tracking-wider text-volt">{t('DAILY QUESTS')}</h2>
        <span className="text-xs text-white/40">{t('reset at midnight')}</span>
      </div>
      <ul className="mt-3 grid gap-3">
        {quests.map((q) => {
          const p = progressOf(s, q)
          const done = p >= q.goal
          const claimed = isClaimed(s, q)
          return (
            <li key={q.id} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className={`text-sm ${claimed ? 'text-white/40 line-through' : ''}`}>{q.text}</div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-edge">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${done ? 'bar-shine bg-acid' : 'bg-volt'}`}
                    style={{ width: `${(p / q.goal) * 100}%` }}
                  />
                </div>
              </div>
              {claimed ? (
                <span className="w-20 text-center text-xs text-acid">✓ {t('done')}</span>
              ) : done ? (
                <button
                  className="neon-btn anim-pulse w-20 bg-acid px-2 py-2 text-[11px] text-void"
                  onClick={() => {
                    if (game.claimQuest(q.id, q.xp)) {
                      sfx.play('quest')
                      fx.burst('var(--color-acid)', undefined, 20)
                      fx.text(`+${q.xp} XP`, 'var(--color-acid)')
                      fx.buzz([10, 30, 10])
                    }
                  }}
                >
                  <bdi dir="ltr">+{q.xp} XP</bdi>
                </button>
              ) : (
                <span className="w-20 text-center text-xs text-white/50">
                  {p}/{q.goal}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
