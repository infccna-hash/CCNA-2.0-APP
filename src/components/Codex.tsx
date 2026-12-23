import { isRtl, t } from '../i18n'
import { useMemo, useState } from 'react'
import { allLessons } from '../content'
import { codex, flatCodex } from '../content/codex'
import type { CodexNode } from '../game/types'
import { sfx } from '../game/sfx'
import { Byte } from './Characters'
import { Shell } from './LessonPlayer'
import { fade } from '../game/theme'

// Colour per top branch, so you always know which layer you are in.
const BRANCH_COLOR: Record<string, string> = {
  link: 'var(--color-cyan)',
  internet: 'var(--color-pink)',
  transport: 'var(--color-volt)',
  services: 'var(--color-acid)',
  mgmt: 'var(--color-amber)',
  security: 'var(--color-ember)',
  aiops: 'var(--color-violet)',
}

const SEEN_KEY = 'neon-grid-codex-seen'
const ALL = flatCodex()
// Only real protocols count as explored, not the layer and group rows.
const LEAVES = ALL.filter((x) => !x.node.children?.length)
const total = LEAVES.length

function loadSeen(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'))
  } catch {
    return new Set()
  }
}

/** The Codex: a protocol tree. Tap a node to open it, see how it works, and grow its children. */
export function Codex({ onBack }: { onBack: () => void }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const [seen, setSeen] = useState<Set<string>>(loadSeen)
  const [query, setQuery] = useState('')

  const markSeen = (id: string) => {
    if (seen.has(id) || !LEAVES.some((x) => x.node.id === id)) return
    const s = new Set(seen).add(id)
    setSeen(s)
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...s]))
    } catch {
      /* fine: the explored count just will not survive a reload */
    }
  }

  const toggle = (id: string) => {
    setOpen((o) => {
      const n = new Set(o)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
    markSeen(id)
    sfx.play('tap')
  }

  /** Jump from a search hit: open every ancestor and the node itself. */
  const reveal = (id: string) => {
    const hit = ALL.find((x) => x.node.id === id)
    if (!hit) return
    setOpen((o) => new Set([...o, ...hit.path, id]))
    setQuery('')
    markSeen(id)
    requestAnimationFrame(() => document.getElementById(`codex-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const hits = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return ALL.filter(({ node }) =>
      [node.name, node.tag ?? '', node.summary, ...(node.facts ?? [])].some((t) => t.toLowerCase().includes(q)),
    ).slice(0, 12)
  }, [query])

  const explored = LEAVES.filter((x) => seen.has(x.node.id)).length

  return (
    <Shell onExit={onBack} progress={explored / total} right={<span className="text-xs text-white/50">{explored}/{total}</span>}>
      <div className="mb-4 flex items-center gap-3">
        <span className="anim-bob">
          <Byte size={52} mood={explored === total ? 'happy' : 'idle'} />
        </span>
        <div>
          <h1 className="glitch-text font-display text-2xl text-cyan glow-cyan" data-text={t('THE CODEX')}>
            {t('THE CODEX')}
          </h1>
          <p className="text-sm text-white/60">{t("Byte's protocol archive. Tap a branch to grow it, tap a protocol to see it work.")}</p>
        </div>
      </div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('Search: ospf, 443, trunk...')}
        aria-label={t('Search the Codex')}
        className="mb-4 w-full rounded-xl border-2 border-edge bg-black/40 px-4 py-2 font-mono text-sm text-white outline-none focus:border-cyan"
      />
      {query.trim() ? (
        <div className="grid gap-2">
          {hits.length === 0 && <p className="text-sm text-white/50">{t('Nothing in the archive matches that.')}</p>}
          {hits.map(({ node, path }) => (
            <button key={node.id} className="chip text-start" onClick={() => reveal(node.id)}>
              <span className="font-display text-sm" style={{ color: BRANCH_COLOR[path[0] ?? node.id] }}>
                {node.name}
              </span>
              {node.tag && <span className="ms-2 font-mono text-xs text-white/50">{node.tag}</span>}
              <div className="mt-1 line-clamp-2 text-xs text-white/60">{node.summary}</div>
            </button>
          ))}
        </div>
      ) : (
        <div className="codex-root pb-10">
          {codex.map((n) => (
            <Branch key={n.id} node={n} depth={0} color={BRANCH_COLOR[n.id]} open={open} seen={seen} onToggle={toggle} />
          ))}
        </div>
      )}
    </Shell>
  )
}

function Branch({
  node,
  depth,
  color,
  open,
  seen,
  onToggle,
}: {
  node: CodexNode
  depth: number
  color: string
  open: Set<string>
  seen: Set<string>
  onToggle: (id: string) => void
}) {
  const isOpen = open.has(node.id)
  const kids = node.children ?? []
  const lesson = node.lesson ? allLessons.find((l) => l.id === node.lesson) : undefined
  return (
    <div id={`codex-${node.id}`} className={depth > 0 ? 'codex-child' : 'mb-3'} style={{ '--c': color } as React.CSSProperties}>
      <button
        onClick={() => onToggle(node.id)}
        aria-expanded={isOpen}
        className={`codex-node flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-start transition ${
          isOpen ? 'bg-[color-mix(in_srgb,var(--c)_12%,transparent)]' : 'bg-panel/80 hover:bg-panel'
        }`}
        style={{ borderColor: isOpen ? color : 'var(--color-branch)' }}
      >
        <span
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-xs transition-transform duration-300"
          style={{ borderColor: color, color, transform: isOpen ? 'rotate(90deg)' : isRtl() ? 'rotate(180deg)' : 'none', boxShadow: isOpen ? `0 0 12px ${color}` : 'none' }}
          aria-hidden
        >
          ▶
        </span>
        <span className="min-w-0 flex-1">
          <span className={`font-display ${depth === 0 ? 'text-base' : 'text-sm'}`} style={{ color }}>
            {node.name}
          </span>
          {node.tag && <span className="ms-2 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[11px] text-white/60">{node.tag}</span>}
          {!isOpen && <span className="mt-0.5 block truncate text-xs text-white/45">{node.summary}</span>}
        </span>
        {kids.length > 0 && <span className="shrink-0 text-[11px] text-white/40">{kids.length} ▾</span>}
        {!kids.length && !seen.has(node.id) && <span className="h-2 w-2 shrink-0 rounded-full anim-pulse" style={{ background: color }} title={t('Not explored yet')} />}
      </button>
      {isOpen && (
        <div className="anim-grow">
          <Detail node={node} color={color} lessonTitle={lesson?.title} />
          {kids.length > 0 && (
            <div className="codex-kids ms-3.5 border-s-2 ps-4" style={{ borderColor: fade(color, 33) }}>
              {kids.map((k, i) => (
                <div key={k.id} className="anim-branch" style={{ animationDelay: `${i * 60}ms` }}>
                  <Branch node={k} depth={depth + 1} color={color} open={open} seen={seen} onToggle={onToggle} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Detail({ node, color, lessonTitle }: { node: CodexNode; color: string; lessonTitle?: string }) {
  return (
    <div className="my-2 ms-3.5 rounded-xl border border-edge bg-black/45 p-3 text-sm">
      <p className="text-white/85">{node.summary}</p>
      {node.facts && (
        <ul className="mt-3 grid gap-1.5">
          {node.facts.map((f) => (
            <li key={f} className="flex gap-2 text-white/75">
              <span style={{ color }} aria-hidden>
                ◆
              </span>
              <span>{f}</span>
            </li>
          ))}
        </ul>
      )}
      {node.steps && node.actors && <Flow actors={node.actors} steps={node.steps} color={color} />}
      {node.commands && (
        <div dir="ltr" className="mt-3 rounded-lg border border-acid/30 bg-black p-2 font-mono text-xs text-acid">
          {node.commands.map((c) => (
            <div key={c} className="whitespace-pre-wrap break-words">
              <span className="text-acid/40">› </span>
              {c}
            </div>
          ))}
        </div>
      )}
      {lessonTitle && (
        <div className="mt-3 text-xs text-white/45">
          {t('Trained in mission:')} <span style={{ color }}>{lessonTitle}</span>
        </div>
      )}
    </div>
  )
}

/** An animated message-flow (sequence) diagram. Each step slides across in turn. */
function Flow({ actors, steps, color }: { actors: string[]; steps: NonNullable<CodexNode['steps']>; color: string }) {
  const [run, setRun] = useState(0)
  const n = actors.length
  const x = (i: number) => ((i + 0.5) / n) * 100
  const STEP = 0.75 // seconds per message
  return (
    <div className="mt-4">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[11px] tracking-[0.25em] text-white/40">{t('MESSAGE FLOW')}</span>
        <button className="text-xs underline" style={{ color }} onClick={() => setRun((r) => r + 1)}>
          ↻ {t('replay')}
        </button>
      </div>
      <div key={run} dir="ltr" className="relative rounded-lg border border-edge/70 bg-void/60 px-1 pb-3">
        {actors.map((a, i) => (
          <div key={a} className="pointer-events-none absolute top-8 bottom-1 border-l border-dashed border-white/15" style={{ left: `${x(i)}%` }} />
        ))}
        <div className="relative flex py-2">
          {actors.map((a) => (
            <div key={a} className="flex-1 px-1 text-center">
              <span className="inline-block rounded-md border px-2 py-0.5 font-display text-[10px] leading-tight" style={{ borderColor: color, color }}>
                {a}
              </span>
            </div>
          ))}
        </div>
        {steps.map((s, i) => {
          const self = s.from === s.to
          const lo = Math.min(x(s.from), x(s.to))
          const hi = Math.max(x(s.from), x(s.to))
          const right = s.to > s.from
          const pad = self ? { paddingLeft: `${Math.max(0, lo - 22)}%`, paddingRight: `${Math.max(0, 100 - lo - 22)}%` } : { paddingLeft: `${lo}%`, paddingRight: `${100 - hi}%` }
          return (
            <div key={i} className="flow-step relative mt-1.5" style={{ ...pad, animationDelay: `${i * STEP}s` }}>
              {self ? (
                <div className="rounded border border-dashed px-1.5 py-1 text-center text-[11px] text-white/75" style={{ borderColor: fade(color, 53) }}>
                  {s.label}
                </div>
              ) : (
                <>
                  <div className="px-1 text-center text-[11px] leading-tight text-white/80">{s.label}</div>
                  <div className="relative mt-1 h-2">
                    <div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2" style={{ background: color }} />
                    <span
                      className="absolute top-1/2 -translate-y-1/2 text-[10px] leading-none"
                      style={{ color, [right ? 'right' : 'left']: '-4px' }}
                      aria-hidden
                    >
                      {right ? '▶' : '◀'}
                    </span>
                    <span
                      className={`flow-packet absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full ${right ? '' : 'flow-left'}`}
                      style={{ background: 'var(--color-white)', boxShadow: `0 0 10px ${color}`, animationDelay: `${i * STEP}s` }}
                      aria-hidden
                    />
                  </div>
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
