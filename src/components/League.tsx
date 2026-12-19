import { useEffect, useState } from 'react'
import { cloud, cloudEnabled, useCloud, type LeagueRow } from '../game/cloud'
import { useGame } from '../game/store'
import { Byte } from './Characters'
import { Shell } from './LessonPlayer'

/** Weekly league: sign in with an email link, then race other runners for XP. Resets every Monday (UTC). */
export function League({ onBack }: { onBack: () => void }) {
  const { session, syncing, error } = useCloud()
  const save = useGame()
  return (
    <Shell onExit={onBack}>
      <div className="text-center">
        <div className="text-xs tracking-[0.3em] text-white/40">THE PACKET COLLECTIVE</div>
        <h1 className="font-display text-2xl text-volt glow-volt">WEEKLY LEAGUE</h1>
        <p className="mt-1 text-sm text-white/50">Earn XP this week to climb. Resets every Monday.</p>
      </div>
      <div className="mt-6 flex-1">
        {!cloudEnabled ? (
          <Note>The league opens soon. Your progress is saved on this device until then.</Note>
        ) : !session ? (
          <SignIn />
        ) : (
          <Board me={save.callsign} syncing={syncing} />
        )}
        {error && <p className="mt-4 text-center text-sm text-ember">Sync problem: {error}</p>}
      </div>
      {session && (
        <button className="mt-6 text-sm text-white/40 underline" onClick={() => cloud.signOut()}>
          Sign out ({session.user.email})
        </button>
      )}
    </Shell>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border-2 border-edge bg-panel p-4">
      <Byte size={48} />
      <p>{children}</p>
    </div>
  )
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (sent) return <Note>Link sent. Open it on this device to join the league. Your progress comes with you.</Note>
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        const problem = await cloud.sendLink(email.trim())
        setBusy(false)
        if (problem) setErr(problem)
        else setSent(true)
      }}
    >
      <Note>Sign in to save your progress in the cloud, play on any device and race other runners.</Note>
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
        autoComplete="email"
        className="rounded-xl border-2 border-edge bg-panel p-4 text-white outline-none focus:border-volt"
        aria-label="Email"
      />
      <button className="neon-btn bg-volt text-void" disabled={busy || !email.trim()}>
        {busy ? 'Sending…' : 'Email me a sign-in link'}
      </button>
      {err && <p className="text-sm text-ember">{err}</p>}
    </form>
  )
}

function Board({ me, syncing }: { me: string; syncing: boolean }) {
  const [rows, setRows] = useState<LeagueRow[] | string | null>(null)
  useEffect(() => {
    if (syncing) return
    cloud.league().then(setRows)
  }, [syncing])
  if (rows === null || syncing) return <p className="text-center text-white/50">Syncing…</p>
  if (typeof rows === 'string') return <p className="text-center text-ember">{rows}</p>
  if (rows.length === 0) return <Note>Nobody has scored this week yet. Clear a mission to take first place, {me}.</Note>
  return (
    <ol className="grid gap-2">
      {rows.map((r, i) => (
        <li
          key={r.callsign + i}
          className={`flex items-center gap-3 rounded-xl border-2 p-3 ${r.is_me ? 'border-volt bg-volt/10' : 'border-edge bg-panel'}`}
        >
          <span className={`w-6 text-center font-display ${i < 3 ? 'text-volt' : 'text-white/40'}`}>{i + 1}</span>
          <span className="flex-1 truncate">{r.callsign}</span>
          <span className="text-cyan">{r.xp} XP</span>
        </li>
      ))}
    </ol>
  )
}
