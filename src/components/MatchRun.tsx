import { dirOf, t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { sfx } from '../game/sfx'
import { fx } from './Fx'
import { Shell } from './LessonPlayer'

export const SECONDS = 60
export const PENALTY = 3

export interface Board {
  heads: [string, string]
  left: number[] // row ids, in display order
  right: number[]
}

export interface RunResult {
  score: number
  missed: number[] // rows that were mixed up
}

/** A timed matching run: tap one card on each side. Cable Match and the speed drills both play on this. */
export function MatchRun<B extends Board>({
  first,
  next,
  text,
  hint,
  onExit,
  onOver,
}: {
  first: () => B
  next: (round: number, missed: number[]) => B // missed: rows mixed up on the board just cleared
  text: (board: B, side: 0 | 1, row: number) => string
  hint: (row: number) => string
  onExit: () => void
  onOver: (r: RunResult) => void
}) {
  const [round, setRound] = useState(0)
  const [board, setBoard] = useState(first)
  const [picked, setPicked] = useState<{ side: 0 | 1; row: number } | null>(null)
  const [matched, setMatched] = useState<number[]>([])
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [missed, setMissed] = useState<number[]>([])
  const [slips, setSlips] = useState<number[]>([]) // mixed up on this board
  const [correction, setCorrection] = useState<{ pair: string; hint: string } | null>(null)
  const [left, setLeft] = useState(SECONDS)
  const done = useRef(false)

  useEffect(() => {
    if (left <= 0) {
      if (!done.current) {
        done.current = true
        onOver({ score, missed: [...missed].sort((a, b) => a - b) })
      }
      return
    }
    if (left <= 5) sfx.play('tick')
    const timer = setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  const tap = (side: 0 | 1, row: number) => {
    if (left <= 0) return
    if (!picked || picked.side === side) {
      setPicked(picked?.row === row ? null : { side, row })
      return
    }
    setPicked(null)
    if (picked.row === row) {
      const n = streak + 1
      setScore(score + 1)
      setStreak(n)
      setCorrection(null)
      fx.burst('var(--color-volt)')
      fx.buzz(10)
      sfx.play(n % 4 === 0 ? 'combo' : 'correct')
      if (matched.length + 1 === board.left.length) {
        setRound(round + 1)
        setBoard(next(round + 1, slips))
        setSlips([])
        setMatched([])
      } else setMatched([...matched, row])
    } else {
      setStreak(0)
      setMissed([...new Set([...missed, picked.row, row])])
      setSlips([...new Set([...slips, picked.row, row])])
      setCorrection({
        pair: `${text(board, picked.side, picked.row)} = ${text(board, side, picked.row)}`,
        hint: hint(picked.row),
      })
      setLeft((s) => Math.max(0, s - PENALTY))
      fx.text(`-${PENALTY}s`, 'var(--color-ember)')
      fx.shake()
      fx.buzz([20, 40, 20])
      sfx.play('wrong')
    }
  }

  return (
    <Shell
      onExit={onExit}
      progress={left / SECONDS}
      right={<span className={`font-display ${left <= 10 ? 'anim-urgent text-ember' : 'text-volt'}`}>{left}s</span>}
    >
      <div className="flex items-center gap-4">
        <div key={`score-${score}`} className="anim-pop font-display text-5xl text-volt glow-volt" aria-label={t('Score {n}', { n: score })}>
          {score}
        </div>
        {streak >= 2 && (
          <span key={`streak-${streak}`} className="anim-combo rounded-full bg-volt px-2 py-0.5 font-display text-[10px] text-void">
            ϟ x{streak}
          </span>
        )}
      </div>
      <div key={round} className="anim-slide mt-6 grid grid-cols-2 gap-3">
        {([0, 1] as const).map((side) => (
          <div key={side} className="grid content-start gap-3">
            <h2 className="text-center text-sm text-white/60">{board.heads[side]}</h2>
            {(side === 0 ? board.left : board.right).map((row) => {
              const gone = matched.includes(row)
              const on = picked?.side === side && picked.row === row
              return (
                <button
                  key={row}
                  dir={dirOf(text(board, side, row))}
                  disabled={gone}
                  aria-pressed={on}
                  onClick={() => tap(side, row)}
                  className={`chip h-20 px-2 text-base leading-snug ${gone ? 'used' : on ? 'selected' : ''}`}
                >
                  {text(board, side, row)}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div className="mt-5 min-h-14 text-center" aria-live="polite">
        {correction && (
          <>
            <p dir={dirOf(correction.pair)} className="text-ember">{correction.pair}</p>
            <p className="mt-1 text-sm text-white/50">{correction.hint}</p>
          </>
        )}
      </div>
    </Shell>
  )
}
