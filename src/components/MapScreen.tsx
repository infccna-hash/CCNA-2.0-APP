import { useState } from 'react'
import { districts } from '../content'
import type { District } from '../game/types'
import { useGame } from '../game/store'
import { Byte, NullFace } from './Characters'
import { Hud } from './Hud'

export type MapAction =
  | { kind: 'lesson'; lessonId: string; practice: boolean }
  | { kind: 'boss'; districtId: string }

// Zig-zag offsets for the Duolingo-style path.
const OFFSETS = [0, 52, 78, 52, 0, -52, -78, -52]

export function MapScreen({
  onPlay,
  onReset,
  onTransfer,
}: {
  onPlay: (a: MapAction) => void
  onReset: () => void
  onTransfer: () => void
}) {
  const s = useGame()
  const noHearts = s.hearts <= 0
  const [armed, setArmed] = useState(false) // reset needs a second tap
  return (
    <div className="min-h-full">
      <Hud />
      <main className="mx-auto max-w-lg px-4 pb-24">
        <div className="mt-6 text-center">
          <div className="text-xs tracking-[0.4em] text-white/40">NEON GRID · 2089</div>
          <h1 className="font-display text-2xl text-cyan glow-cyan anim-flicker">CITY NETWORK MAP</h1>
          {s.callsign && <div className="mt-1 text-sm text-pink">runner: {s.callsign}</div>}
          <button onClick={onTransfer} className="neon-btn mt-4 border-2 border-volt bg-transparent px-5 py-2 text-sm text-volt">
            ⇅ Move my progress
          </button>
        </div>
        {noHearts && (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-ember/50 bg-[#2a0710] p-3 text-sm">
            <Byte size={44} mood="sad" />
            <p>
              Firewall breached. Wait for hearts to recharge, or replay a cleared node as a <b className="text-acid">practice run</b> to
              repair one.
            </p>
          </div>
        )}
        {districts.map((d, i) => (
          <DistrictPath key={d.id} d={d} onPlay={onPlay} gate={i > 0 ? districts[i - 1] : undefined} />
        ))}
        <button
          onClick={() => (armed ? (onReset(), setArmed(false)) : setArmed(true))}
          onBlur={() => setArmed(false)}
          className={`mx-auto mt-16 block text-xs underline ${armed ? 'text-ember' : 'text-white/25 hover:text-white/60'}`}
        >
          {armed ? 'Tap again to erase all progress on this device' : 'Reset progress'}
        </button>
      </main>
    </div>
  )
}

function DistrictPath({ d, onPlay, gate }: { d: District; onPlay: (a: MapAction) => void; gate?: District }) {
  const s = useGame()
  const restored = s.bossesDefeated.includes(d.id)
  const noHearts = s.hearts <= 0
  // A district opens once the previous district's boss is beaten.
  const gated = !!gate?.boss && !s.bossesDefeated.includes(gate.id)
  const firstOpen = gated ? -2 : d.lessons.findIndex((l) => !s.completed[l.id])
  const allDone = d.lessons.length > 0 && firstOpen === -1

  if (!d.available) {
    return (
      <section className="mt-10 rounded-2xl border-2 border-dashed border-edge p-5 text-center opacity-70">
        <div className="flex items-center justify-center gap-3">
          <NullFace size={40} />
          <div className="text-left">
            <div className="text-xs tracking-[0.3em] text-white/40">ACT {d.act} · LOCKED</div>
            <div className="font-display text-lg" style={{ color: d.color }}>
              {d.name}
            </div>
          </div>
        </div>
        <p className="mt-2 text-sm text-white/50">
          {d.domain} · {d.weight} of the exam
        </p>
        <p className="mt-1 text-xs text-ember">Controlled by NULL. Coming soon.</p>
      </section>
    )
  }

  return (
    <section className="mt-8">
      <div
        className="rounded-2xl border-2 p-4"
        style={{ borderColor: d.color, background: `linear-gradient(135deg, ${d.color}22, transparent)` }}
      >
        <div className="text-xs tracking-[0.3em] text-white/50">ACT {d.act} · {restored ? 'RESTORED' : 'DARK'}</div>
        <div className="font-display text-xl" style={{ color: d.color, textShadow: `0 0 12px ${d.color}` }}>
          {d.name}
        </div>
        <p className="text-sm text-white/60">
          {d.domain} · {d.weight} of the exam
        </p>
        {gated && gate?.boss && <p className="mt-1 text-xs text-ember">Defeat the {gate.boss.name} to enter.</p>}
      </div>

      <div className="relative mt-6 flex flex-col items-center gap-5">
        {d.lessons.map((l, i) => {
          const done = !!s.completed[l.id]
          const current = i === firstOpen
          const locked = !done && !current
          const disabled = locked || (current && noHearts)
          return (
            <div key={l.id} className="flex flex-col items-center" style={{ transform: `translateX(${OFFSETS[i % OFFSETS.length]}px)` }}>
              <button
                disabled={disabled}
                onClick={() => onPlay({ kind: 'lesson', lessonId: l.id, practice: done })}
                className={`relative grid h-[72px] w-[72px] place-items-center rounded-full border-4 font-display text-2xl transition-transform active:translate-y-1 ${
                  current ? 'anim-pulse' : ''
                }`}
                style={{
                  borderColor: locked ? '#2a1650' : d.color,
                  background: done ? d.color : locked ? '#120726' : '#07020f',
                  color: done ? '#07020f' : locked ? '#ffffff33' : d.color,
                  boxShadow: locked ? '0 5px 0 #0008' : `0 5px 0 #0008, 0 0 18px ${d.color}88`,
                }}
                aria-label={`${l.title}${done ? ' (cleared)' : locked ? ' (locked)' : ''}`}
              >
                {locked ? '⌧' : l.icon}
                {done && (s.completed[l.id]?.best ?? 0) === 100 && (
                  <span className="absolute -top-1 -right-1 text-sm text-volt glow-volt">★</span>
                )}
              </button>
              <span className={`mt-1 text-xs ${locked ? 'text-white/30' : 'text-white/80'}`}>
                {current && !noHearts ? '▶ ' : ''}
                {l.title}
              </span>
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
                borderColor: allDone ? (restored ? d.color : '#ff4b5c') : '#2a1650',
                background: restored ? `${d.color}33` : '#16020a',
                opacity: allDone ? 1 : 0.4,
                boxShadow: '0 6px 0 #0008',
              }}
              aria-label={`Boss: ${d.boss.name}`}
            >
              {restored ? <span className="font-display text-3xl" style={{ color: d.color }}>✓</span> : <NullFace size={56} />}
            </button>
            <span className="mt-1 text-xs text-ember">
              BOSS · {d.boss.name}
              {restored ? ' (defeated)' : ''}
            </span>
          </div>
        )}
      </div>
    </section>
  )
}
