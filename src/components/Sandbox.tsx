import { isRtl, t } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { type Mode, type Line, promptOf, run } from '../game/sandbox/cli'
import { buildGoals, metGoals } from '../game/sandbox/goals'
import { type Device, type Kind, type Sandbox as Net, emptySandbox, ipStr, maskLen, prettyIf } from '../game/sandbox/model'
import { physUp } from '../game/sandbox/net'
import { MAX_DEVICES, addDevice, connect, moveDevice, removeDevice, removeLink } from '../game/sandbox/ops'
import { NODE_NAME } from '../game/cabling'
import { game, useGame } from '../game/store'
import { sfx } from '../game/sfx'
import { Byte } from './Characters'
import { fx } from './Fx'
import { DeviceShape } from './Labs'
import { Shell } from './LessonPlayer'
import { ink } from '../game/theme'

// Free-build sandbox: place devices, cable them, configure them from real consoles and ping.
// The layout is kept on this device only (it is not part of the transfer code); goals cleared are.

const KEY = 'neon-grid-sandbox-v1'
const W = 100
const H = 70
export const HOP_MS = 230
const COLOR = 'var(--color-acid)'

function loadNet(): Net {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const sb = JSON.parse(raw) as Net
      if (Array.isArray(sb.devices) && Array.isArray(sb.links) && typeof sb.seq === 'number') return sb
    }
  } catch {
    /* corrupt or blocked: start empty */
  }
  return emptySandbox()
}

function saveNet(sb: Net) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sb))
  } catch {
    /* ignore */
  }
}

/** A free spot for a new device: routers on top, switches in the middle, PCs at the bottom, like a real diagram. */
function freeSpot(sb: Net, kind: Kind) {
  const rows = { router: [10, 21], switch: [33, 21], pc: [56, 45] }[kind]
  const xs = [50, 28, 72, 14, 86, 39, 61]
  for (const y of rows) for (const x of xs) if (sb.devices.every((d) => Math.hypot(d.x - x, d.y - y) > 9)) return { x, y }
  for (let y = 12; y <= H - 10; y += 10) for (const x of xs) if (sb.devices.every((d) => Math.hypot(d.x - x, d.y - y) > 9)) return { x, y }
  return { x: 50, y: 33 }
}

export type Tool = 'move' | 'cable' | 'delete'
export interface Term {
  mode: Mode
  lines: (Line | { text: string; tone: 'cmd' })[]
}

export function Sandbox({ onBack }: { onBack: () => void }) {
  const save = useGame()
  const [sb, setSb] = useState<Net>(loadNet)
  const [sel, setSel] = useState<string | null>(() => loadNet().devices[0]?.id ?? null)
  const [tool, setTool] = useState<Tool>('move')
  const [cableFrom, setCableFrom] = useState<string | null>(null)
  const [terms, setTerms] = useState<Record<string, Term>>({})
  const [anim, setAnim] = useState<{
    path: string[]
    ok: boolean
    i: number
  } | null>(null)
  const [note, setNote] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null)
  const [showGoals, setShowGoals] = useState(true)
  const [confirmClear, setConfirmClear] = useState(false)

  useEffect(() => saveNet(sb), [sb])

  // Goals are checked against the live network after every change.
  const met = useMemo(() => metGoals(sb), [sb])
  useEffect(() => {
    for (const id of met) {
      const g = buildGoals.find((x) => x.id === id)!
      if (!game.clearBuild(id)) continue
      game.finish({ xp: g.xp, accuracy: 0 })
      sfx.play('win')
      fx.confetti()
      fx.text(`+${g.xp} XP`, COLOR, { x: innerWidth / 2, y: innerHeight * 0.3 }, true)
      setNote({ text: t('Goal cleared: {goal} (+{xp} XP)', { goal: g.title, xp: g.xp }), tone: 'ok' })
    }
  }, [met])

  // Packet animation along the path of the last ping or traceroute.
  useEffect(() => {
    if (!anim) return
    const t = window.setTimeout(
      () => setAnim((a) => (!a ? a : a.i < a.path.length - 1 ? { ...a, i: a.i + 1 } : null)),
      anim.i < anim.path.length - 1 ? HOP_MS : 700,
    )
    return () => clearTimeout(t)
  }, [anim])

  useEffect(() => {
    if (!note) return
    const t = window.setTimeout(() => setNote(null), 3200)
    return () => clearTimeout(t)
  }, [note])

  const device = sb.devices.find((d) => d.id === sel) ?? null
  const term: Term = (sel && terms[sel]) || { mode: { m: 'exec' }, lines: [] }

  function add(kind: Kind) {
    const at = freeSpot(sb, kind)
    const r = addDevice(sb, kind, at.x, at.y)
    if (!r.id)
      return setNote({
        text: t('The sandbox holds {n} devices at most.', { n: MAX_DEVICES }),
        tone: 'err',
      })
    sfx.play('tap')
    setSb(r.sb)
    setSel(r.id)
  }

  function tapDevice(id: string) {
    if (tool === 'delete') {
      const d = sb.devices.find((x) => x.id === id)!
      sfx.play('hit')
      setSb(removeDevice(sb, id))
      setTerms(({ [id]: _, ...rest }) => rest)
      if (sel === id) setSel(null)
      setNote({ text: t('{device} removed.', { device: d.name }), tone: 'ok' })
      return
    }
    if (tool === 'cable') {
      if (!cableFrom) {
        sfx.play('tap')
        return setCableFrom(id)
      }
      const r = connect(sb, cableFrom, id)
      setCableFrom(null)
      if (r.error) {
        sfx.play('wrong')
        return setNote({ text: r.error, tone: 'err' })
      }
      sfx.play('zap')
      setSb(r.sb)
      const l = r.sb.links[r.sb.links.length - 1]
      const name = (x: string) => r.sb.devices.find((d) => d.id === x)!.name
      setNote({
        text: t('Cabled {a} to {b}.', {
          a: `${name(l.a.dev)} ${prettyIf(l.a.port, true)}`,
          b: `${name(l.b.dev)} ${prettyIf(l.b.port, true)}`,
        }),
        tone: 'ok',
      })
      return
    }
    sfx.play('tap')
    setSel(id)
  }

  function send(raw: string) {
    if (!device) return
    const r = run(sb, device.id, term.mode, raw)
    const prompt = promptOf(device, term.mode)
    setTerms((t) => ({
      ...t,
      [device.id]: {
        mode: r.mode,
        lines: [...term.lines, { text: `${prompt} ${raw}`, tone: 'cmd' as const }, ...r.out].slice(-300),
      },
    }))
    if (r.sb !== sb) setSb(r.sb)
    if (r.anim && r.anim.path.length > 1) {
      setAnim({ ...r.anim, i: 0 })
      sfx.play(r.anim.ok ? 'correct' : 'wrong')
    }
  }

  const done = buildGoals.filter((g) => save.builds.includes(g.id)).length
  return (
    <Shell
      onExit={onBack}
      progress={done / buildGoals.length}
      right={
        <span className="text-xs text-white/50">
          {done}/{buildGoals.length}
        </span>
      }
    >
      <div className="mb-3 flex items-center gap-3">
        <span className="anim-bob">
          <Byte size={44} />
        </span>
        <div>
          <h1 className="glitch-text font-display text-xl text-acid" data-text={t('FREE BUILD')} style={{ textShadow: '0 0 10px color-mix(in srgb, var(--color-acid) 60%, transparent)' }}>
            {t('FREE BUILD')}
          </h1>
          <p className="text-xs text-white/60">{t('Your own grid. Place devices, cable them, configure them, ping. Nothing is scripted.')}</p>
        </div>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {(['router', 'switch', 'pc'] as Kind[]).map((k) => (
          <button
            key={k}
            className="rounded-lg border-2 border-acid bg-acid/10 px-2 py-1 font-display text-[10px] text-acid active:scale-95"
            onClick={() => add(k)}
          >
            + {NODE_NAME[k]}
          </button>
        ))}
        <span className="flex-1" />
        <div className="flex gap-1">
          {(['move', 'cable', 'delete'] as Tool[]).map((x) => (
            <button
              key={x}
              aria-pressed={tool === x}
              className={`rounded-lg border-2 px-2 py-1 text-[11px] ${tool === x ? (x === 'delete' ? 'border-ember bg-ember/20 text-ember' : 'border-cyan bg-cyan/15 text-cyan') : 'border-edge text-white/60'}`}
              onClick={() => {
                sfx.play('tap')
                setTool(x)
                setCableFrom(null)
              }}
            >
              {x === 'move' ? `✥ ${t('Select')}` : x === 'cable' ? `⌇ ${t('Cable')}` : `✕ ${t('Del')}`}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-1 h-4 text-[11px] text-white/45">
        {tool === 'cable'
          ? cableFrom
            ? t('Now tap the device to cable {device} to.', { device: sb.devices.find((d) => d.id === cableFrom)?.name ?? '' })
            : t('Tap the first device of the cable.')
          : tool === 'delete'
            ? t('Tap a device or a cable to remove it.')
            : sb.devices.length
              ? t('Tap a device to open its console. Drag to move it.')
              : t('Add a few devices to start.')}
      </div>

      <Canvas
        sb={sb}
        sel={sel}
        tool={tool}
        cableFrom={cableFrom}
        anim={anim}
        onTap={tapDevice}
        onMove={(id, x, y) => setSb((s) => moveDevice(s, id, x, y))}
        onCut={(i) => {
          sfx.play('hit')
          setSb(removeLink(sb, i))
          setNote({ text: t('Cable removed.'), tone: 'ok' })
        }}
      />

      <div className="mt-1 flex h-5 items-center justify-between text-[11px]">
        <span className={note ? (note.tone === 'ok' ? 'anim-rise text-acid' : 'anim-rise text-ember') : 'text-white/30'}>
          {note?.text ?? t('{n}/{max} devices · {cables} cables', { n: sb.devices.length, max: MAX_DEVICES, cables: sb.links.length })}
        </span>
        {sb.devices.length > 0 && (
          <button
            className={`shrink-0 ${confirmClear ? 'text-ember' : 'text-white/40 hover:text-white/70'}`}
            onClick={() => {
              if (!confirmClear) return setConfirmClear(true)
              setSb(emptySandbox())
              setTerms({})
              setSel(null)
              setConfirmClear(false)
            }}
            onBlur={() => setConfirmClear(false)}
          >
            {confirmClear ? t('Tap again to clear everything') : t('Clear canvas')}
          </button>
        )}
      </div>

      {device ? (
        <SbConsole key={device.id} device={device} term={term} onSend={send} />
      ) : (
        <div className="rounded-xl border-2 border-dashed border-edge p-4 text-center text-sm text-white/40">
          {sb.devices.length ? t('Select a device to open its console.') : t('Start with + Switch and two + PC, then Cable them.')}
        </div>
      )}

      <section className="mt-4 pb-10">
        <button
          className="mb-2 flex w-full items-center justify-between font-display text-xs tracking-[0.3em] text-acid"
          onClick={() => setShowGoals((v) => !v)}
        >
          <span>{t('BUILD GOALS')}</span>
          <span className="text-white/40">{showGoals ? '▾' : isRtl() ? '◂' : '▸'}</span>
        </button>
        {showGoals && (
          <ol className="grid gap-2">
            {buildGoals.map((g, i) => (
              <Goal
                key={g.id}
                n={i + 1}
                title={g.title}
                brief={g.brief}
                hint={g.hint}
                xp={g.xp}
                cleared={save.builds.includes(g.id)}
                live={met.includes(g.id)}
              />
            ))}
          </ol>
        )}
      </section>
    </Shell>
  )
}

function Goal(p: { n: number; title: string; brief: string; hint: string; xp: number; cleared: boolean; live: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <li className={`rounded-xl border-2 p-3 text-sm ${p.cleared ? 'border-acid/50 bg-acid/5' : 'border-edge bg-panel/60'}`}>
      <div className="flex items-start gap-2">
        <span
          className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] ${p.cleared ? 'bg-acid text-void' : 'border border-white/30 text-white/50'}`}
        >
          {p.cleared ? '✓' : p.n}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className={`font-display text-xs ${p.cleared ? 'text-acid' : 'text-white'}`}>{p.title}</span>
            <span className="shrink-0 text-[11px] text-white/40">{p.cleared ? (p.live ? t('working now') : t('cleared')) : <bdi dir="ltr">+{p.xp} XP</bdi>}</span>
          </div>
          <p className="mt-0.5 text-white/65">{p.brief}</p>
          <button className="mt-1 text-[11px] text-volt/80 hover:text-volt" onClick={() => setOpen((v) => !v)}>
            {open ? t('Hide hint') : t('Hint')}
          </button>
          {open && <p className="anim-rise mt-1 text-[12px] text-white/55">{p.hint}</p>}
        </div>
      </div>
    </li>
  )
}

// ---------- Canvas ----------
type Spot = { x: number; y: number }
/** A cable (two ends) or a device (one spot) that has failed. */
export type Dead = [Spot] | [Spot, Spot]

export function Canvas({
  sb,
  sel,
  tool,
  cableFrom,
  anim,
  onTap,
  onMove,
  onCut,
  dead,
}: {
  sb: Net
  sel: string | null
  tool: Tool
  cableFrom: string | null
  anim: { path: string[]; ok: boolean; i: number } | null
  onTap: (id: string) => void
  onMove: (id: string, x: number, y: number) => void
  onCut: (i: number) => void
  dead?: Dead // what a stress test just broke, drawn where it used to be
}) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{
    id: string
    dx: number
    dy: number
    sx: number
    sy: number
    moved: boolean
  } | null>(null)
  const pos = (id: string) => sb.devices.find((d) => d.id === id)
  const toSvg = (e: React.PointerEvent) => {
    const m = svg.current!.getScreenCTM()!.inverse()
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m)
    return { x: p.x, y: p.y }
  }
  const at = anim ? pos(anim.path[anim.i]) : null

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${W} ${H}`}
      className="w-full touch-none select-none rounded-xl border-2 border-edge bg-black/50"
      role="group"
      aria-label={t('Your network')}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const p = toSvg(e)
        if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) < 1.5) return
        d.moved = true
        onMove(d.id, Math.round(Math.min(W - 6, Math.max(6, p.x - d.dx))), Math.round(Math.min(H - 10, Math.max(6, p.y - d.dy))))
      }}
      onPointerUp={() => {
        const d = drag.current
        drag.current = null
        if (d && !d.moved) onTap(d.id)
      }}
      onPointerLeave={() => (drag.current = null)}
    >
      <defs>
        <pattern id="sb-grid" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M5 0H0V5" fill="none" stroke={ink(3)} strokeWidth="0.3" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#sb-grid)" />
      {sb.links.map((l, i) => {
        const a = pos(l.a.dev)
        const b = pos(l.b.dev)
        if (!a || !b) return null
        // Lights and port names sit a fixed distance from each device, port names off to the side of the cable.
        const len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))
        const ux = (b.x - a.x) / len
        const uy = (b.y - a.y) / len
        const along = (from: Device, dist: number, side = 0) => {
          const k = from === a ? 1 : -1
          const d = Math.min(dist, len / 2 - 1)
          return { x: from.x + ux * d * k - uy * side, y: from.y + uy * d * k + ux * side }
        }
        const light = (d: Device, port: string) => {
          const p = along(d, 5.5)
          return <circle cx={p.x} cy={p.y} r="0.9" fill={physUp(sb, d, port) ? 'var(--color-acid)' : 'var(--color-ember)'} />
        }
        const label = (d: Device, port: string) => {
          // A cable leaving downward starts past the device's name, which sits right under the icon.
          const down = d === a ? uy : -uy
          const upright = Math.abs(uy) > 0.9
          const p = along(d, down > 0.5 ? 12 : 7.5, upright ? 1.5 : 2.4)
          return (
            <text x={p.x} y={p.y + 0.7} fontSize="2.1" fill={ink(53)} textAnchor={upright ? (uy > 0 ? 'end' : 'start') : 'middle'} fontFamily="monospace">
              {prettyIf(port, true)}
            </text>
          )
        }
        return (
          <g key={`${l.a.dev}${l.a.port}${l.b.dev}`}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={COLOR} strokeOpacity="0.45" strokeWidth="0.7" />
            {light(a, l.a.port)}
            {light(b, l.b.port)}
            {label(a, l.a.port)}
            {label(b, l.b.port)}
            {tool === 'delete' && (
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="var(--color-ember)"
                strokeOpacity="0.25"
                strokeWidth="3"
                style={{ cursor: 'pointer' }}
                onClick={() => onCut(i)}
                role="button"
                aria-label={t('Remove cable')}
              />
            )}
          </g>
        )
      })}
      {sb.devices.map((d) => {
        const active = d.id === sel && tool === 'move'
        const picked = d.id === cableFrom
        const stroke = active || picked ? 'var(--color-white)' : tool === 'delete' ? 'var(--color-ember)' : COLOR
        const ip = d.kind === 'pc' ? d.ifaces.fastethernet0.ip : undefined
        return (
          <g
            key={d.id}
            transform={`translate(${d.x} ${d.y})`}
            style={{ cursor: tool === 'move' ? 'grab' : 'pointer' }}
            role="button"
            tabIndex={0}
            aria-label={`${d.name}${`, ${tool === 'delete' ? t('remove') : tool === 'cable' ? t('cable') : t('open console')}`}`}
            onPointerDown={(e) => {
              if (tool !== 'move') return onTap(d.id)
              const p = toSvg(e)
              drag.current = {
                id: d.id,
                dx: p.x - d.x,
                dy: p.y - d.y,
                sx: p.x,
                sy: p.y,
                moved: false,
              }
            }}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onTap(d.id)}
          >
            {(active || picked) && <circle r="6.5" fill="none" stroke={picked ? 'var(--color-cyan)' : COLOR} strokeWidth="0.4" className="lab-ring" />}
            <g
              style={{
                filter: active ? `drop-shadow(0 0 1.2px ${COLOR})` : undefined,
              }}
            >
              <DeviceShape kind={d.kind} stroke={stroke} />
            </g>
            <text y="8.2" fontSize="2.6" fill={active ? 'var(--color-white)' : ink(73)} textAnchor="middle" fontFamily="Orbitron, sans-serif">
              {d.name}
            </text>
            {ip && (
              <text y="10.6" fontSize="1.9" fill={ink(40)} textAnchor="middle" fontFamily="monospace">
                {ipStr(ip.addr)}/{maskLen(ip.mask)}
              </text>
            )}
          </g>
        )
      })}
      {dead && <DeadMark at={dead} />}
      {at && (
        <circle
          r="1.5"
          fill="var(--color-white)"
          style={{
            transform: `translate(${at.x}px, ${at.y}px)`,
            transition: `transform ${HOP_MS}ms linear`,
            filter: `drop-shadow(0 0 1.5px ${anim!.ok ? 'var(--color-acid)' : 'var(--color-ember)'})`,
          }}
        />
      )}
    </svg>
  )
}

function DeadMark({ at: [a, b] }: { at: Dead }) {
  const x = b ? (a.x + b.x) / 2 : a.x
  const y = b ? (a.y + b.y) / 2 : a.y
  return (
    <g stroke="var(--color-ember)" pointerEvents="none">
      {b && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth="0.6" strokeDasharray="1.6 1.6" />}
      <path d={`M${x - 2.6} ${y - 2.6}l5.2 5.2m0 -5.2l-5.2 5.2`} strokeWidth="1.1" strokeLinecap="round" className="anim-pop" style={{ transformOrigin: `${x}px ${y}px` }} />
    </g>
  )
}

// ---------- Console ----------
const TONE: Record<string, string> = {
  dim: 'text-acid/50',
  log: 'text-volt',
  err: 'text-ember',
  ok: 'text-acid',
  cmd: 'text-white',
}

/** Starter commands for the current mode, so a phone keyboard has less to type. */
function chipsFor(d: Device, mode: Mode, lab?: boolean): string[] {
  if (d.kind === 'pc') return [lab ? 'ip ' : 'ip 192.168.1.10 255.255.255.0 192.168.1.1', 'ipconfig', 'ping ', 'tracert ']
  switch (mode.m) {
    case 'exec':
      return d.kind === 'router'
        ? ['conf t', 'show ip interface brief', 'show ip route', 'show ip ospf neighbor', 'show running-config', 'ping ']
        : ['conf t', 'show vlan brief', 'show interfaces trunk', 'show ip interface brief', 'show running-config', 'ping ']
    case 'config':
      return d.kind === 'router'
        ? ['interface g0/0', 'interface g0/0.10', 'router ospf 1', 'ip route ', 'hostname ', 'end']
        : ['interface fa0/1', 'interface vlan 1', 'vlan 10', 'ip default-gateway ', 'hostname ', 'end']
    case 'if':
      return d.kind === 'router'
        ? ['ip address ', 'no shutdown', mode.name.includes('.') ? 'encapsulation dot1q ' : 'shutdown', 'exit', 'end']
        : mode.name.startsWith('vlan')
          ? ['ip address ', 'no shutdown', 'exit', 'end']
          : ['switchport mode access', 'switchport access vlan ', 'switchport mode trunk', 'switchport trunk allowed vlan ', 'exit', 'end']
    case 'router':
      return ['network ', 'passive-interface ', 'router-id ', 'exit', 'end']
    case 'vlan':
      return ['name ', 'exit', 'end']
  }
}

/** lab: the network is already configured, so skip the from-scratch tips. */
export function SbConsole({ device, term, onSend, lab }: { device: Device; term: Term; onSend: (raw: string) => void; lab?: boolean }) {
  const [val, setVal] = useState('')
  const [hist, setHist] = useState<string[]>([])
  const [hi, setHi] = useState(-1)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight })
  }, [term.lines.length])
  const ios = device.kind !== 'pc'
  return (
    <div dir="ltr" className="rounded-xl border-2 border-acid/40 bg-black font-mono text-[12px] text-acid shadow-[0_0_24px_var(--glow-acid)]">
      <div className="flex items-center justify-between border-b border-acid/20 px-3 py-1.5 text-[11px] text-acid/50">
        <span>
          {device.name} · {ios ? t('console') : 'Command Prompt'}
        </span>
        <span>{t('type ? for help')}</span>
      </div>
      <div ref={box} className="h-56 overflow-y-auto px-3 py-2" onClick={() => input.current?.focus()}>
        {term.lines.length === 0 && (
          <div dir={isRtl() ? 'rtl' : 'ltr'} className="text-acid/40">
            {lab
              ? t(ios ? 'Connected to {device}. Start with a show command.' : 'Connected to {device}. Try ipconfig or a ping.', { device: device.name })
              : ios
                ? `${t('Connected to {device}. You are in privileged EXEC: conf t to configure.', { device: device.name })}${device.kind === 'router' ? ` ${t('Router ports start shut down.')}` : ''}`
                : t('{device} has no address yet. Try: {cmd}', { device: device.name, cmd: 'ip 192.168.1.10 255.255.255.0 192.168.1.1' })}
          </div>
        )}
        {term.lines.map((l, i) => (
          <pre key={i} className={`whitespace-pre-wrap break-words ${TONE[l.tone ?? ''] ?? ''}`}>
            {l.text}
          </pre>
        ))}
      </div>
      <form
        className="flex items-center gap-2 border-t border-acid/20 px-3 py-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!val.trim()) return
          onSend(val)
          setHist((h) => [...h, val])
          setHi(-1)
          setVal('')
        }}
      >
        <span className="shrink-0 text-acid/70">{promptOf(device, term.mode)}</span>
        <input
          ref={input}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && hist.length) {
              e.preventDefault()
              const n = hi < 0 ? hist.length - 1 : Math.max(0, hi - 1)
              setHi(n)
              setVal(hist[n])
            } else if (e.key === 'ArrowDown' && hi >= 0) {
              e.preventDefault()
              const n = hi + 1
              if (n >= hist.length) {
                setHi(-1)
                setVal('')
              } else {
                setHi(n)
                setVal(hist[n])
              }
            }
          }}
          aria-label={t('{device} command', { device: device.name })}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-white outline-none"
        />
        <button className="shrink-0 rounded bg-acid px-2 py-0.5 text-void" disabled={!val.trim()}>
          ⏎
        </button>
      </form>
      <div className="flex flex-wrap gap-1.5 border-t border-acid/20 px-3 py-2">
        {chipsFor(device, term.mode, lab).map((c) => (
          <button
            key={c}
            type="button"
            className="rounded border border-acid/30 px-1.5 py-0.5 text-[11px] text-acid/80 hover:bg-acid/10"
            onClick={() => {
              if (!c.endsWith(' ') && c !== 'ip 192.168.1.10 255.255.255.0 192.168.1.1') return onSend(c)
              setVal(c)
              input.current?.focus()
            }}
          >
            {c.trim()}
          </button>
        ))}
      </div>
    </div>
  )
}
