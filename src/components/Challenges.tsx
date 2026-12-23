import { dirOf, isRtl, t } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Challenge } from '../game/types'
import { matchesCommand, norm } from '../game/cli'
import { sfx } from '../game/sfx'

export interface ChallengeProps<T extends Challenge = Challenge> {
  c: T
  locked: boolean
  onDone: (correct: boolean) => void
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Shuffle, but never leave the list in its original (answer) order when it has 2+ items. */
export function scramble<T>(arr: T[]): T[] {
  if (arr.length < 2) return arr
  let a = shuffle(arr)
  for (let tries = 0; tries < 5 && a.every((x, i) => x === arr[i]); tries++) a = shuffle(arr)
  return a
}

export { norm }

export const TYPE_LABEL: Record<Challenge['type'], string> = {
  mcq: t('Decrypt'),
  match: t('Link match'),
  order: t('Packet order'),
  fill: t('Fill the config'),
  terminal: t('Terminal'),
  sprint: t('Subnet sprint'),
}

function CheckButton({ disabled, onClick, label = t('Check') }: { disabled: boolean; onClick: () => void; label?: string }) {
  return (
    <button className="neon-btn w-full bg-cyan text-void" disabled={disabled} onClick={onClick}>
      {label}
    </button>
  )
}

// ---------- Decrypt (multiple choice) ----------
function Mcq({ c, locked, onDone }: ChallengeProps<Extract<Challenge, { type: 'mcq' }>>) {
  const order = useMemo(() => scramble(c.options.map((_, i) => i)), [c])
  const [pick, setPick] = useState<number | null>(null)
  const [checked, setChecked] = useState(false)
  return (
    <Body
      footer={
        <CheckButton
          disabled={pick === null || locked}
          onClick={() => {
            setChecked(true)
            onDone(pick === c.answer)
          }}
        />
      }
    >
      <div className="grid gap-3">
        {order.map((i) => {
          const state = checked ? (i === c.answer ? 'good' : i === pick ? 'bad' : '') : pick === i ? 'selected' : ''
          return (
            <button key={i} disabled={locked} className={`chip text-start ${state}`} onClick={() => setPick(i)}>
              {c.options[i]}
            </button>
          )
        })}
      </div>
    </Body>
  )
}

// ---------- Fill the config ----------
function Fill({ c, locked, onDone }: ChallengeProps<Extract<Challenge, { type: 'fill' }>>) {
  const order = useMemo(() => scramble(c.options.map((_, i) => i)), [c])
  const [pick, setPick] = useState<number | null>(null)
  const [checked, setChecked] = useState(false)
  const slotState = checked ? (pick === c.answer ? 'text-acid' : 'text-ember') : 'text-cyan'
  return (
    <Body
      footer={
        <CheckButton
          disabled={pick === null || locked}
          onClick={() => {
            setChecked(true)
            onDone(pick === c.answer)
          }}
        />
      }
    >
      <div
        dir={dirOf(c.before + c.after)}
        className="mb-6 rounded-xl border-2 border-edge bg-black/60 p-4 text-[15px] leading-relaxed break-words whitespace-pre-wrap">
        <span className="text-acid/80">{c.before}</span>{' '}
        <span className={`inline-block min-w-24 border-b-2 border-dashed border-cyan px-1 ${slotState}`}>
          {pick !== null ? c.options[pick] : '\u00a0'}
        </span>{' '}
        <span className="text-acid/80">{c.after}</span>
      </div>
      <div className="flex flex-wrap gap-3">
        {order.map((i) => (
          <button key={i} disabled={locked} className={`chip ${pick === i ? 'selected' : ''}`} onClick={() => setPick(i)}>
            {c.options[i]}
          </button>
        ))}
      </div>
    </Body>
  )
}

// ---------- Packet order ----------
function Order({ c, locked, onDone }: ChallengeProps<Extract<Challenge, { type: 'order' }>>) {
  const bank = useMemo(() => scramble(c.items.map((_, i) => i)), [c])
  const [line, setLine] = useState<number[]>([])
  const [checked, setChecked] = useState(false)
  const correct = line.every((v, i) => c.items[v] === c.items[i])
  return (
    <Body
      footer={
        <CheckButton
          disabled={line.length !== c.items.length || locked}
          onClick={() => {
            setChecked(true)
            onDone(correct)
          }}
        />
      }
    >
      <div className="mb-6 flex min-h-28 flex-wrap content-start gap-2 rounded-xl border-2 border-dashed border-edge p-3">
        {line.length === 0 && <span className="self-center px-2 text-sm text-white/40">{t('Tap blocks in order…')}</span>}
        {line.map((v, pos) => (
          <button
            key={v}
            disabled={locked}
            className={`chip anim-pop ${checked ? (c.items[v] === c.items[pos] ? 'good' : 'bad') : 'selected'}`}
            onClick={() => setLine(line.filter((x) => x !== v))}
          >
            <span className="me-1 text-xs text-white/40">{pos + 1}</span>
            {c.items[v]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {bank.map((v) => {
          const used = line.includes(v)
          return (
            <button key={v} disabled={used || locked} className={`chip ${used ? 'used' : ''}`} onClick={() => setLine([...line, v])}>
              {c.items[v]}
            </button>
          )
        })}
      </div>
    </Body>
  )
}

// ---------- Link match ----------
function Match({ c, locked, onDone }: ChallengeProps<Extract<Challenge, { type: 'match' }>>) {
  const left = useMemo(() => shuffle(c.pairs.map((_, i) => i)), [c])
  const right = useMemo(() => scramble(c.pairs.map((_, i) => i)), [c])
  const [selL, setSelL] = useState<number | null>(null)
  const [selR, setSelR] = useState<number | null>(null)
  const [done, setDone] = useState<number[]>([])
  const [bad, setBad] = useState<[number, number] | null>(null)
  const mistakes = useRef(0)

  useEffect(() => {
    if (selL === null || selR === null) return
    if (selL === selR) {
      const next = [...done, selL]
      setDone(next)
      if (next.length === c.pairs.length) onDone(mistakes.current === 0)
    } else {
      mistakes.current++
      setBad([selL, selR])
      setTimeout(() => setBad(null), 350)
    }
    setSelL(null)
    setSelR(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selL, selR])

  const cls = (side: 'l' | 'r', i: number) => {
    if (done.includes(i)) return 'good'
    if (bad && bad[side === 'l' ? 0 : 1] === i) return 'bad'
    if ((side === 'l' ? selL : selR) === i) return 'selected'
    return ''
  }
  return (
    <Body footer={<p className="text-center text-sm text-white/50">{t('Tap one on each side to link them.')}</p>}>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-3">
          {left.map((i) => (
            <button key={i} disabled={locked || done.includes(i)} className={`chip ${cls('l', i)}`} onClick={() => setSelL(i)}>
              {c.pairs[i][0]}
            </button>
          ))}
        </div>
        <div className="grid gap-3">
          {right.map((i) => (
            <button key={i} disabled={locked || done.includes(i)} className={`chip ${cls('r', i)}`} onClick={() => setSelR(i)}>
              {c.pairs[i][1]}
            </button>
          ))}
        </div>
      </div>
    </Body>
  )
}

// ---------- Terminal ----------
/** Title bar that matches the prompt: a Cisco console, a Windows shell or a Linux terminal. */
function windowTitle(device: string) {
  if (/router|switch/i.test(device)) return `NEON-GRID-${device.match(/router|switch/i)![0].toUpperCase().slice(0, 1)}1 · console`
  if (/^[a-z]:\\/i.test(device)) return 'NEON-GRID-PC · Command Prompt'
  const host = device.match(/@([\w-]+)/)?.[1]
  return host ? `${host} · terminal` : 'NEON-GRID-PC · terminal'
}

function Terminal({ c, locked, onDone }: ChallengeProps<Extract<Challenge, { type: 'terminal' }>>) {
  const [val, setVal] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const submit = () => {
    if (!val.trim() || locked) return
    // Only Cisco IOS takes shortened keywords; PC shells need the full command.
    const ios = /router|switch/i.test(c.device)
    onDone(c.accept.some((a) => (ios ? matchesCommand(val, a) : norm(a) === norm(val))))
  }
  return (
    <Body footer={<CheckButton disabled={!val.trim() || locked} onClick={submit} label={t('Enter')} />}>
      <div dir="ltr" className="rounded-xl border-2 border-acid/40 bg-black p-4 font-mono text-acid shadow-[0_0_24px_var(--glow-acid)]">
        <div className="mb-2 text-xs text-acid/50">{windowTitle(c.device)}</div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <span className="shrink-0">{c.device}</span>
          <input
            ref={ref}
            value={val}
            disabled={locked}
            onChange={(e) => setVal(e.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            className="w-full min-w-0 bg-transparent outline-none caret-acid"
            aria-label={t('Command')}
          />
        </form>
      </div>
      {/router|switch/i.test(c.device) && (
        <p className="mt-3 text-sm text-white/40">{t('Shorten keywords like a real router: "sh ip int b" and "conf t" work.')}</p>
      )}
    </Body>
  )
}

// ---------- Subnet sprint (timed) ----------
function Sprint({ c, locked, onDone }: ChallengeProps<Extract<Challenge, { type: 'sprint' }>>) {
  const [val, setVal] = useState('')
  const [left, setLeft] = useState(c.seconds)
  const finished = useRef(false)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const finish = (ok: boolean) => {
    if (finished.current) return
    finished.current = true
    onDone(ok)
  }
  useEffect(() => {
    if (locked) return
    if (left <= 0) {
      finish(false)
      return
    }
    if (left <= 5) sfx.play('tick')
    const t = setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, locked])
  const submit = () => {
    if (!val.trim() || locked) return
    finish(c.accept.some((a) => norm(a) === norm(val)))
  }
  const pct = (left / c.seconds) * 100
  return (
    <Body footer={<CheckButton disabled={!val.trim() || locked} onClick={submit} />}>
      <div className="mb-4 h-3 overflow-hidden rounded-full bg-edge">
        <div
          className={`h-full transition-all duration-1000 ease-linear ${left <= 5 ? 'bg-ember' : 'bg-volt'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className={`mb-4 text-center font-display text-4xl ${left <= 5 ? 'text-ember glitch' : 'text-volt glow-volt'}`}>
        {left}s
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <input
          ref={ref}
          value={val}
          disabled={locked}
          inputMode={/^\d+$/.test(c.accept[0]) ? 'numeric' : 'text'}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => setVal(e.target.value)}
          autoComplete="off"
          dir="ltr"
          placeholder={t('Your answer')}
          className="w-full rounded-xl border-2 border-edge bg-panel p-4 text-center text-2xl text-white outline-none focus:border-volt"
          aria-label={t('Answer')}
        />
      </form>
    </Body>
  )
}

function Body({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1">{children}</div>
      <div className="pt-6">{footer}</div>
    </div>
  )
}

export function ChallengeView(props: ChallengeProps) {
  const { c } = props
  switch (c.type) {
    case 'mcq':
      return <Mcq {...props} c={c} />
    case 'fill':
      return <Fill {...props} c={c} />
    case 'order':
      return <Order {...props} c={c} />
    case 'match':
      return <Match {...props} c={c} />
    case 'terminal':
      return <Terminal {...props} c={c} />
    case 'sprint':
      return <Sprint {...props} c={c} />
  }
}

export function answerText(c: Challenge): string {
  switch (c.type) {
    case 'mcq':
    case 'fill':
      return c.options[c.answer]
    case 'order':
      return c.items.join(isRtl() ? ' ← ' : ' → ')
    case 'match':
      return c.pairs.map((p) => `${p[0]} = ${p[1]}`).join(', ')
    case 'terminal':
    case 'sprint':
      return c.accept[0]
  }
}
