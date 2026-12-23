import { useEffect, useState } from 'react'

// Lightweight effects layer: particle bursts, floating text, screen flashes and shakes.
// Everything is CSS-driven and skipped when the player asks for reduced motion.

type Item =
  | { id: number; kind: 'burst'; x: number; y: number; color: string; count: number }
  | { id: number; kind: 'text'; x: number; y: number; color: string; text: string; big?: boolean }
  | { id: number; kind: 'flash'; color: string }
  | { id: number; kind: 'bolt'; x: number; y: number; tx: number; ty: number; color: string }

let items: Item[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

// Remember where the player last tapped, so effects start from their finger.
let last = { x: innerWidth / 2, y: innerHeight / 2 }
if (typeof window !== 'undefined') {
  addEventListener('pointerdown', (e) => (last = { x: e.clientX, y: e.clientY }), true)
}

type NoId<T> = T extends unknown ? Omit<T, 'id'> : never

function add(item: NoId<Item>, ms: number) {
  if (reduced()) return
  const id = nextId++
  items = [...items, { ...item, id } as Item]
  emit()
  setTimeout(() => {
    items = items.filter((i) => i.id !== id)
    emit()
  }, ms)
}

export const fx = {
  /** Short vibration on phones that support it. */
  buzz(pattern: number | number[]) {
    if (reduced() || typeof navigator === 'undefined' || !navigator.vibrate) return
    try {
      navigator.vibrate(pattern)
    } catch {
      /* some browsers block it without a user gesture */
    }
  },
  /** A neon bolt flying from the tap point to a target. */
  bolt(to: { x: number; y: number }, color = 'var(--color-cyan)', from = last) {
    add({ kind: 'bolt', x: from.x, y: from.y, tx: to.x, ty: to.y, color }, 260)
  },
  get tap() {
    return last
  },
  burst(color: string, at = last, count = 14) {
    add({ kind: 'burst', x: at.x, y: at.y, color, count }, 800)
  },
  text(text: string, color: string, at = last, big = false) {
    add({ kind: 'text', x: at.x, y: at.y, color, text, big }, 1100)
  },
  flash(color: string) {
    add({ kind: 'flash', color }, 450)
  },
  shake(el: HTMLElement | null = document.getElementById('root')) {
    if (!el || reduced()) return
    el.classList.remove('fx-shake')
    void el.offsetWidth // restart the animation
    el.classList.add('fx-shake')
    setTimeout(() => el.classList.remove('fx-shake'), 450)
  },
  /** Neon confetti from several points across the top of the screen. */
  confetti(colors = ['var(--color-cyan)', 'var(--color-pink)', 'var(--color-volt)', 'var(--color-acid)']) {
    for (let i = 0; i < 5; i++) {
      setTimeout(
        () => fx.burst(colors[i % colors.length], { x: (innerWidth * (i + 0.5)) / 5, y: innerHeight * 0.25 }, 18),
        i * 120,
      )
    }
  },
}

export function FxLayer() {
  const [, setN] = useState(0)
  useEffect(() => {
    const l = () => setN((n) => n + 1)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden>
      {items.map((it) => {
        if (it.kind === 'bolt')
          return (
            <span
              key={it.id}
              className="fx-bolt absolute h-3 w-3 rounded-full"
              style={
                {
                  left: it.x,
                  top: it.y,
                  background: it.color,
                  boxShadow: `0 0 14px 4px ${it.color}`,
                  '--tx': `${it.tx - it.x}px`,
                  '--ty': `${it.ty - it.y}px`,
                } as React.CSSProperties
              }
            />
          )
        if (it.kind === 'flash') return <div key={it.id} className="fx-flash absolute inset-0" style={{ background: it.color }} />
        if (it.kind === 'text')
          return (
            <div
              key={it.id}
              className={`fx-float absolute font-display ${it.big ? 'text-3xl' : 'text-lg'}`}
              style={{ left: it.x, top: it.y, color: it.color, textShadow: `0 0 12px ${it.color}` }}
            >
              {it.text}
            </div>
          )
        return (
          <div key={it.id} className="absolute" style={{ left: it.x, top: it.y }}>
            {Array.from({ length: it.count }, (_, k) => {
              const angle = (k / it.count) * Math.PI * 2 + Math.random() * 0.4
              const dist = 50 + Math.random() * 70
              const size = 4 + Math.random() * 5
              return (
                <span
                  key={k}
                  className="fx-spark absolute rounded-sm"
                  style={
                    {
                      width: size,
                      height: size,
                      background: it.color,
                      boxShadow: `0 0 8px ${it.color}`,
                      '--dx': `${Math.cos(angle) * dist}px`,
                      '--dy': `${Math.sin(angle) * dist}px`,
                    } as React.CSSProperties
                  }
                />
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

/** Counts up from 0 to `to` over `ms`. */
export function useCountUp(to: number, ms = 900) {
  const [v, setV] = useState(reduced() ? to : 0)
  useEffect(() => {
    if (reduced()) return setV(to)
    let raf = 0
    const start = performance.now()
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms)
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to, ms])
  return v
}
