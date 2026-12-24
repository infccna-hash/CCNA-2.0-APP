import { t } from '../i18n'
import { LanguagePicker } from './LanguagePicker'
import { useEffect, useState } from 'react'
import { allLessons, districts } from '../content'
import type { District } from '../game/types'
import { useGame } from '../game/store'
import { Byte, NullFace } from './Characters'
import { Hud } from './Hud'
import { Quests } from './Quests'
import { deckSize, dueCards } from '../game/review'
import { fade, ink, theme, useTheme } from '../game/theme'

export type MapAction =
  | { kind: 'lesson'; lessonId: string; practice: boolean }
  | { kind: 'boss'; districtId: string }

// Zig-zag offsets for the Duolingo-style path.
const titleOf = (id: string) => allLessons.find((l) => l.id === id)!.title

const OFFSETS = [0, 52, 78, 52, 0, -52, -78, -52]

export function MapScreen({
  onPlay,
  onReset,
  onTransfer,
  onArcade,
  onCables,
  onCableRun,
  onDrills,
  onCodex,
  onLabs,
  onSandbox,
  onDesigns,
  onReview,
  onExam,
}: {
  onPlay: (a: MapAction) => void
  onReset: () => void
  onTransfer: () => void
  onArcade: () => void
  onCables: () => void
  onCableRun: () => void
  onDrills: () => void
  onCodex: () => void
  onLabs: () => void
  onSandbox: () => void
  onDesigns: () => void
  onReview: () => void
  onExam: () => void
}) {
  const s = useGame()
  const noHearts = s.hearts <= 0
  const light = useTheme() === 'light'
  const [armed, setArmed] = useState(false) // reset needs a second tap
  return (
    <div className="min-h-full">
      <Hud />
      <main className="mx-auto max-w-lg px-4 pb-24">
        <Skyline lit={s.bossesDefeated.length} />
        <div className="relative isolate -mt-4 text-center">
          <div className="pointer-events-none absolute inset-x-6 -top-4 -bottom-2 -z-10 rounded-3xl bg-void/75 blur-md" aria-hidden />
          <div className="text-xs tracking-[0.4em] text-white/40">NEON GRID · 2089</div>
          <h1 className="font-display text-2xl text-cyan glow-cyan anim-flicker">{t('CITY NETWORK MAP')}</h1>
          {s.callsign && <div className="mt-1 text-sm text-pink">{t('runner: {name}', { name: s.callsign })}</div>}
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button onClick={onExam} className="neon-btn border-2 border-cyan bg-cyan px-4 py-2 text-xs text-void">
              ◎ {t('Mock Exam')}
            </button>
            <button
              onClick={onReview}
              disabled={deckSize(s) === 0}
              title={deckSize(s) === 0 ? t('Missed questions land here') : undefined}
              className="neon-btn relative border-2 border-pink bg-pink/10 px-4 py-2 text-xs text-pink"
            >
              ⟲ {t('Weak spots')}
              {dueCards(s).length > 0 && (
                <span className="anim-pop absolute -top-2 -end-2 grid h-5 min-w-5 place-items-center rounded-full bg-pink px-1 font-display text-[10px] text-void">
                  {dueCards(s).length}
                </span>
              )}
            </button>
            <button onClick={onCodex} className="neon-btn border-2 border-cyan bg-cyan/10 px-4 py-2 text-xs text-cyan">
              ◈ {t('Codex')}
            </button>
            <button
              onClick={onLabs}
              disabled={!s.completed['u2-cables']}
              title={s.completed['u2-cables'] ? undefined : t('Clear {mission} to unlock', { mission: titleOf('u2-cables') })}
              className="neon-btn border-2 border-acid bg-acid/10 px-4 py-2 text-xs text-acid"
            >
              ⌁ {t('Labs')}{s.completed['u2-cables'] ? '' : ` ${t('(locked)')}`}
            </button>
            <button onClick={onSandbox} className="neon-btn border-2 border-acid bg-transparent px-4 py-2 text-xs text-acid">
              ✥ {t('Free Build')}
            </button>
            <button onClick={onDesigns} className="neon-btn border-2 border-volt bg-volt/10 px-4 py-2 text-xs text-volt">
              ✎ {t('Design Missions')}
            </button>
            <button
              onClick={onArcade}
              disabled={!s.completed['u4-subnet']}
              title={s.completed['u4-subnet'] ? undefined : t('Clear {mission} to unlock', { mission: titleOf('u4-subnet') })}
              className="neon-btn border-2 border-volt bg-volt/10 px-4 py-2 text-xs text-volt"
            >
              ◢ {t('Subnet Arcade')}{s.completed['u4-subnet'] ? '' : ` ${t('(locked)')}`}
            </button>
            <button onClick={onDrills} className="neon-btn border-2 border-pink bg-pink/10 px-4 py-2 text-xs text-pink">
              ϟ {t('Speed Drills')}
            </button>
            <button onClick={onCables} className="neon-btn border-2 border-volt bg-volt/10 px-4 py-2 text-xs text-volt">
              ⇄ {t('Cable Match')}
            </button>
            <button onClick={onCableRun} className="neon-btn border-2 border-acid bg-acid/10 px-4 py-2 text-xs text-acid">
              ⌇ {t('Cable Run')}
            </button>
            <button onClick={onTransfer} className="neon-btn border-2 border-edge bg-transparent px-4 py-2 text-xs text-white/70">
              ⇅ {t('Move progress')}
            </button>
            <button onClick={() => theme.toggle()} className="neon-btn border-2 border-edge bg-transparent px-4 py-2 text-xs text-white/70">
              {light ? `☾ ${t('Dark mode')}` : `☀ ${t('Light mode')}`}
            </button>
          </div>
        </div>
        <LanguagePicker className="mt-4" />
        <Quests />
        {noHearts && (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-ember/50 bg-ember-deep p-3 text-sm">
            <Byte size={44} mood="sad" />
            <p>
              {t('Firewall breached. Wait for hearts to recharge, or replay a cleared node as a practice run to repair one.')}
            </p>
          </div>
        )}
        {districts.map((d, i) => (
          <DistrictPath key={d.id} d={d} index={i} onPlay={onPlay} gate={i > 0 ? districts[i - 1] : undefined} />
        ))}
        <button
          onClick={() => (armed ? (onReset(), setArmed(false)) : setArmed(true))}
          onBlur={() => setArmed(false)}
          className={`mx-auto mt-16 block text-xs underline ${armed ? 'text-ember' : 'text-white/25 hover:text-white/60'}`}
        >
          {armed ? t('Tap again to erase all progress on this device') : t('Reset progress')}
        </button>
      </main>
    </div>
  )
}

function DistrictPath({
  d,
  index,
  onPlay,
  gate,
}: {
  d: District
  index: number
  onPlay: (a: MapAction) => void
  gate?: District
}) {
  const s = useGame()
  const restored = s.bossesDefeated.includes(d.id)
  const noHearts = s.hearts <= 0
  // A district opens once the previous district's boss is beaten.
  const gated = !!gate?.boss && !s.bossesDefeated.includes(gate.id)
  const firstOpen = gated ? -2 : d.lessons.findIndex((l) => !s.completed[l.id])
  const allDone = d.lessons.length > 0 && firstOpen === -1

  if (!d.available) {
    return (
      <section className="district mt-10 rounded-2xl border-2 border-dashed border-edge p-5 text-center opacity-70">
        <div className="flex items-center justify-center gap-3">
          <NullFace size={40} />
          <div className="text-start">
            <div className="text-xs tracking-[0.3em] text-white/40">{t('ACT {n}', { n: d.act })} · {t('LOCKED')}</div>
            <div className="font-display text-lg" style={{ color: d.color }}>
              {d.name}
            </div>
          </div>
        </div>
        <p className="mt-2 text-sm text-white/50">
          {d.domain} · {t('{weight} of the exam', { weight: d.weight })}
        </p>
        <p className="mt-1 text-xs text-ember">{t('Controlled by NULL. Coming soon.')}</p>
      </section>
    )
  }

  return (
    <section className="district mt-8">
      <div
        className={`rounded-2xl border-2 p-4 ${restored ? 'anim-sweep' : ''}`}
        style={{
          borderColor: d.color,
          backgroundColor: 'transparent',
          boxShadow: restored ? `0 0 24px ${fade(d.color, 33)}, inset 0 0 24px ${fade(d.color, 13)}` : undefined,
          ...(restored ? {} : { background: `linear-gradient(135deg, ${fade(d.color, 13)}, transparent)` }),
        }}
      >
        <div className="text-xs tracking-[0.3em] text-white/50">{t('ACT {n}', { n: d.act })} · {restored ? t('RESTORED') : t('DARK')}</div>
        <div className="font-display text-xl" style={{ color: d.color, textShadow: `0 0 12px ${d.color}` }}>
          {d.name}
        </div>
        <p className="text-sm text-white/60">
          {d.domain} · {t('{weight} of the exam', { weight: d.weight })}
        </p>
        {gated && gate?.boss && <p className="mt-1 text-xs text-ember">{t('Defeat the {boss} to enter.', { boss: gate.boss.name })}</p>}
      </div>

      <div className="relative mt-6 flex flex-col items-center gap-5">
        {d.lessons.map((l, i) => {
          const done = !!s.completed[l.id]
          const current = i === firstOpen
          const locked = !done && !current
          const disabled = locked || (current && noHearts)
          const x = OFFSETS[i % OFFSETS.length]
          const prevX = i > 0 ? OFFSETS[(i - 1) % OFFSETS.length] : x
          const lit = done || current
          return (
            <div key={l.id} className="flex flex-col items-center">
              {i > 0 && (
                // Data packets flowing along the path from the previous node
                <div className="-mt-3 mb-2 flex h-6 flex-col justify-between" aria-hidden>
                  {[0.25, 0.5, 0.75].map((k, j) => (
                    <span
                      key={k}
                      className={`block h-1.5 w-1.5 rounded-full ${lit ? 'packet-dot' : ''}`}
                      style={{
                        transform: `translateX(${prevX + (x - prevX) * k}px)`,
                        background: lit ? d.color : 'var(--color-edge)',
                        boxShadow: lit ? `0 0 6px ${d.color}` : undefined,
                        animationDelay: `${j * 0.2}s`,
                      }}
                    />
                  ))}
                </div>
              )}
              <div className="flex flex-col items-center" style={{ transform: `translateX(${x}px)` }}>
              <div className={`relative ${locked ? '' : 'anim-bob'}`} style={{ animationDelay: `${((i + index * 3) * 0.37) % 3}s` }}>
              {current && !noHearts && (
                <span
                  className="anim-orbit pointer-events-none absolute -inset-2 rounded-full border-2 border-dashed"
                  style={{ borderColor: d.color, opacity: 0.6 }}
                  aria-hidden
                />
              )}
              <button
                disabled={disabled}
                onClick={() => onPlay({ kind: 'lesson', lessonId: l.id, practice: done })}
                className={`relative grid h-[72px] w-[72px] place-items-center rounded-full border-4 font-display text-2xl transition-transform active:translate-y-1 ${
                  current ? 'anim-pulse' : ''
                }`}
                style={{
                  borderColor: locked ? 'var(--color-edge)' : d.color,
                  background: done ? d.color : locked ? 'var(--color-panel)' : 'var(--color-void)',
                  color: done ? 'var(--color-void)' : locked ? ink(20) : d.color,
                  boxShadow: locked ? '0 5px 0 var(--shade)' : `0 5px 0 var(--shade), 0 0 18px ${fade(d.color, 53)}`,
                }}
                aria-label={`${l.title}${done ? ` (${t('cleared')})` : locked ? ` (${t('LOCKED').toLowerCase()})` : ''}`}
              >
                {locked ? '⌧' : l.icon}
                {done && (s.completed[l.id]?.best ?? 0) === 100 && (
                  <span className="absolute -top-1 -end-1 text-sm text-volt glow-volt">★</span>
                )}
              </button>
              </div>
              <span className={`mt-1 text-xs ${locked ? 'text-white/30' : 'text-white/80'}`}>
                {current && !noHearts ? '▶ ' : ''}
                {l.title}
              </span>
              </div>
            </div>
          )
        })}

        {d.boss && (
          <div className="mt-3 flex flex-col items-center">
            <button
              disabled={!allDone || noHearts}
              onClick={() => onPlay({ kind: 'boss', districtId: d.id })}
              className={`grid h-24 w-24 place-items-center rounded-3xl border-4 transition-transform active:translate-y-1 ${
                allDone && !restored ? 'anim-pulse' : ''
              }`}
              style={{
                borderColor: allDone ? (restored ? d.color : 'var(--color-ember)') : 'var(--color-edge)',
                background: restored ? fade(d.color, 20) : 'var(--color-null-deep)',
                opacity: allDone ? 1 : 0.4,
                boxShadow: '0 6px 0 var(--shade)',
              }}
              aria-label={`${t('BOSS')}: ${d.boss.name}`}
            >
              {restored ? <span className="font-display text-3xl" style={{ color: d.color }}>✓</span> : <NullFace size={56} />}
            </button>
            <span className="mt-1 text-xs text-ember">
              {t('BOSS')} · {d.boss.name}
              {restored ? ` (${t('defeated')})` : ''}
            </span>
          </div>
        )}
      </div>
    </section>
  )
}

/** Neon skyline: one tower lights up for each district restored. */
const SEEN_KEY = 'neon-grid-skyline-seen'

function Skyline({ lit }: { lit: number }) {
  // Towers lit since the last visit switch on in front of the player, one by one.
  const [seen] = useState(() => {
    try {
      return Number(localStorage.getItem(SEEN_KEY) ?? lit)
    } catch {
      return lit
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(SEEN_KEY, String(lit))
    } catch {
      /* ignore */
    }
  }, [lit])
  const towers = [
    { x: 4, w: 34, h: 70, c: 'var(--color-cyan)' },
    { x: 44, w: 26, h: 110, c: 'var(--color-pink)' },
    { x: 76, w: 40, h: 85, c: 'var(--color-volt)' },
    { x: 122, w: 30, h: 130, c: 'var(--color-acid)' },
    { x: 158, w: 44, h: 95, c: 'var(--color-orange)' },
    { x: 208, w: 28, h: 120, c: 'var(--color-cyan)' },
    { x: 242, w: 38, h: 75, c: 'var(--color-pink)' },
    { x: 286, w: 30, h: 105, c: 'var(--color-volt)' },
  ]
  return (
    <div className="relative -mx-4 h-40 overflow-hidden" aria-hidden>
      <svg viewBox="0 0 320 140" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full opacity-70">
        {towers.map((t, i) => {
          // The whole skyline is lit when all 5 districts are restored.
          const litTowers = (n: number) => Math.round((n * towers.length) / 5)
          const on = i < litTowers(lit)
          const fresh = on && i >= litTowers(seen)
          const freshDelay = 0.4 + (i - litTowers(seen)) * 0.5
          return (
            <g key={i}>
              <rect
                x={t.x}
                y={140 - t.h}
                width={t.w}
                height={t.h}
                fill="var(--color-tower)"
                stroke={on ? t.c : 'var(--color-edge)'}
                strokeWidth="1.5"
                className={fresh ? 'win-on' : ''}
                style={fresh ? { animationDelay: `${freshDelay}s` } : undefined}
              />
              {Array.from({ length: Math.floor(t.h / 14) }, (_, r) =>
                Array.from({ length: Math.floor(t.w / 10) }, (_, c) => (
                  <rect
                    key={`${r}-${c}`}
                    x={t.x + 4 + c * 10}
                    y={140 - t.h + 6 + r * 14}
                    width="4"
                    height="5"
                    fill={on ? t.c : 'var(--color-window)'}
                    className={fresh ? 'win-on' : on ? 'win' : ''}
                    style={{
                      animationDelay: fresh
                        ? `${freshDelay + (r * 0.05 + c * 0.03)}s`
                        : `${((r * 7 + c * 3 + i) % 10) * 0.27}s`,
                    }}
                  />
                )),
              )}
            </g>
          )
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-10 overflow-hidden">
        <div className="grid-floor absolute inset-x-[-50%] top-0 h-40" />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-void to-transparent" />
    </div>
  )
}
