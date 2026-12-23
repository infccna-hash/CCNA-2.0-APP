import { useEffect, useRef, useState } from 'react'
import { isIos } from '../game/cli'
import { type Answer, type ExamSession, optionOrder } from '../game/exam'
import { dirOf, t } from '../i18n'
import type { Challenge } from '../game/types'
import { windowTitle } from './Challenges'

// The mission challenge types again, but exam style: answers can be changed until you
// confirm, and nothing on screen says whether they are right.

interface Props<T extends Challenge = Challenge> {
  c: T
  /** Shuffled option indexes; salt gives a second, different shuffle (the right side of a match). */
  order: (n: number, salt?: number) => number[]
  value: Answer
  onChange: (a: Answer) => void // null while the answer is incomplete
  onSubmit: () => void
}

export function ExamQuestion({ c, session, index, value, onChange, onSubmit }: Omit<Props, 'order'> & { session: ExamSession; index: number }) {
  const p = { value, onChange, onSubmit, order: (n: number, salt?: number) => optionOrder(session, index, n, salt) }
  switch (c.type) {
    case 'mcq':
    case 'fill':
      return <Choice {...p} c={c} />
    case 'order':
      return <Order {...p} c={c} />
    case 'match':
      return <Match {...p} c={c} />
    case 'terminal':
    case 'sprint':
      return <Typed {...p} c={c} />
  }
}

function Choice({ c, order, value, onChange }: Props<Extract<Challenge, { type: 'mcq' | 'fill' }>>) {
  return (
    <>
      {c.type === 'fill' && (
        <div dir={dirOf(c.before + c.after)} className="mb-6 rounded-xl border-2 border-edge bg-black/60 p-4 text-[15px] leading-relaxed break-words whitespace-pre-wrap">
          <span className="text-acid/80">{c.before}</span>{' '}
          <span className="inline-block min-w-24 border-b-2 border-dashed border-cyan px-1 text-cyan">
            {typeof value === 'number' ? c.options[value] : '\u00a0'}
          </span>{' '}
          <span className="text-acid/80">{c.after}</span>
        </div>
      )}
      <div className={c.type === 'fill' ? 'flex flex-wrap gap-3' : 'grid gap-3'}>
        {order(c.options.length).map((i) => (
          <button key={i} aria-pressed={value === i} className={`chip text-start ${value === i ? 'selected' : ''}`} onClick={() => onChange(i)}>
            {c.options[i]}
          </button>
        ))}
      </div>
    </>
  )
}

function Order({ c, order, onChange }: Props<Extract<Challenge, { type: 'order' }>>) {
  const [line, setLine] = useState<number[]>([])
  const update = (next: number[]) => {
    setLine(next)
    onChange(next.length === c.items.length ? next : null)
  }
  return (
    <>
      <div className="mb-6 flex min-h-28 flex-wrap content-start gap-2 rounded-xl border-2 border-dashed border-edge p-3">
        {line.length === 0 && <span className="self-center px-2 text-sm text-white/40">{t('Tap blocks in order…')}</span>}
        {line.map((v, pos) => (
          <button key={v} className="chip selected text-start" onClick={() => update(line.filter((x) => x !== v))}>
            <span className="me-1 text-xs text-white/40">{pos + 1}</span>
            {c.items[v]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {order(c.items.length).map((v) => {
          const used = line.includes(v)
          return (
            <button key={v} disabled={used} className={`chip text-start ${used ? 'used' : ''}`} onClick={() => update([...line, v])}>
              {c.items[v]}
            </button>
          )
        })}
      </div>
    </>
  )
}

function Match({ c, order, onChange }: Props<Extract<Challenge, { type: 'match' }>>) {
  const n = c.pairs.length
  const [links, setLinks] = useState<number[]>(() => Array(n).fill(-1)) // right side given to each left side
  const [sel, setSel] = useState<{ side: 'l' | 'r'; i: number } | null>(null)
  const left = order(n)
  const right = order(n, 1)

  const tap = (side: 'l' | 'r', i: number) => {
    const next = [...links]
    const linkedLeft = side === 'l' ? (links[i] >= 0 ? i : -1) : links.indexOf(i)
    if (linkedLeft >= 0) next[linkedLeft] = -1 // tapping a linked block frees it, ready to link again
    if (sel && sel.side !== side) {
      next[side === 'l' ? i : sel.i] = side === 'l' ? sel.i : i
      setSel(null)
    } else setSel(sel?.i === i && sel.side === side ? null : { side, i })
    setLinks(next)
    onChange(next.every((r) => r >= 0) ? next : null)
  }

  // A linked pair shares a number: the position of its left block on screen.
  const badge = (l: number) => (
    <span className="me-2 inline-grid h-5 w-5 place-items-center rounded-full bg-cyan font-display text-[10px] text-void">{left.indexOf(l) + 1}</span>
  )
  const column = (side: 'l' | 'r', items: number[]) => (
    <div className="grid gap-3">
      {items.map((i) => {
        const l = side === 'l' ? (links[i] >= 0 ? i : -1) : links.indexOf(i)
        const picked = sel?.side === side && sel.i === i
        return (
          <button key={i} aria-pressed={picked} className={`chip text-start ${picked || l >= 0 ? 'selected' : ''}`} onClick={() => tap(side, i)}>
            {l >= 0 && badge(l)}
            {c.pairs[i][side === 'l' ? 0 : 1]}
          </button>
        )
      })}
    </div>
  )
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {column('l', left)}
        {column('r', right)}
      </div>
      <p className="mt-4 text-center text-sm text-white/50">{t('Tap one on each side to link them. Tap a linked block to undo it.')}</p>
    </>
  )
}

function Typed({ c, value, onChange, onSubmit }: Props<Extract<Challenge, { type: 'terminal' | 'sprint' }>>) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const terminal = c.type === 'terminal'
  const input = (
    <input
      ref={ref}
      value={typeof value === 'string' ? value : ''}
      onChange={(e) => onChange(e.target.value.trim() ? e.target.value : null)}
      inputMode={!terminal && /^\d+$/.test(c.accept[0]) ? 'numeric' : 'text'}
      autoCapitalize="off"
      autoCorrect="off"
      autoComplete="off"
      spellCheck={false}
      dir="ltr"
      placeholder={terminal ? undefined : t('Your answer')}
      aria-label={terminal ? t('Command') : t('Answer')}
      className={
        terminal
          ? 'w-full min-w-0 bg-transparent outline-none caret-acid'
          : 'w-full rounded-xl border-2 border-edge bg-panel p-4 text-center text-2xl text-white outline-none focus:border-cyan'
      }
    />
  )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (value !== null) onSubmit()
      }}
    >
      {terminal ? (
        <>
          <div dir="ltr" className="rounded-xl border-2 border-acid/40 bg-black p-4 font-mono text-acid">
            <div className="mb-2 text-xs text-acid/50">{windowTitle(c.device)}</div>
            <div className="flex items-center gap-2">
              <span className="shrink-0">{c.device}</span>
              {input}
            </div>
          </div>
          {isIos(c.device) && <p className="mt-3 text-sm text-white/40">{t('Shortened keywords count, like on a real router.')}</p>}
        </>
      ) : (
        input
      )}
    </form>
  )
}
