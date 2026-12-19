import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { game, type Save } from './store'

// Accounts, cloud saves and the weekly league run on Supabase.
// Without VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY the game still works fully offline.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const cloudEnabled = !!(url && key)
const sb: SupabaseClient | null = cloudEnabled ? createClient(url!, key!) : null

export interface LeagueRow {
  callsign: string
  xp: number
  is_me: boolean
}

interface CloudState {
  session: Session | null
  syncing: boolean
  error: string | null
}

let state: CloudState = { session: null, syncing: false, error: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<CloudState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function useCloud() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/** Pick the save with more progress, so signing in on a new device never loses anything. */
function merge(local: Save, remote: Save | null): Save {
  if (!remote) return local
  const better = remote.xp > local.xp ? remote : local
  const completed = { ...remote.completed }
  for (const [id, v] of Object.entries(local.completed)) {
    const r = completed[id]
    completed[id] = r ? { best: Math.max(r.best, v.best), plays: Math.max(r.plays, v.plays) } : v
  }
  return {
    ...better,
    completed,
    bossesDefeated: [...new Set([...local.bossesDefeated, ...remote.bossesDefeated])],
    seenIntro: true,
  }
}

async function pullAndMerge(session: Session) {
  if (!sb) return
  set({ syncing: true, error: null })
  const local = game.get()
  const { data, error } = await sb.from('profiles').select('save, callsign').eq('id', session.user.id).maybeSingle()
  if (error) return set({ syncing: false, error: error.message })
  if (!data) {
    const { error: e } = await sb
      .from('profiles')
      .insert({ id: session.user.id, callsign: local.callsign || 'runner', save: local })
    if (e) return set({ syncing: false, error: e.message })
    // Credit the XP already earned on this device to the account (in capped steps).
    for (let left = local.xp; left > 0; left -= 60) await sb.rpc('add_xp', { amount: Math.min(60, left) })
  } else {
    game.load(merge(local, data.save as Save | null))
  }
  set({ syncing: false })
  pushSoon()
}

let timer: ReturnType<typeof setTimeout> | undefined
function pushSoon() {
  if (!sb || !state.session) return
  clearTimeout(timer)
  timer = setTimeout(async () => {
    const s = game.get()
    const { error } = await sb!
      .from('profiles')
      .update({ save: s, callsign: s.callsign || 'runner', updated_at: new Date().toISOString() })
      .eq('id', state.session!.user.id)
    if (error) set({ error: error.message })
  }, 1500)
}

if (sb) {
  sb.auth.getSession().then(({ data }) => {
    set({ session: data.session })
    if (data.session) pullAndMerge(data.session)
  })
  sb.auth.onAuthStateChange((event, session) => {
    set({ session })
    if (event === 'SIGNED_IN' && session) pullAndMerge(session)
  })
  game.subscribe(pushSoon)
}

export const cloud = {
  async sendLink(email: string) {
    if (!sb) return 'Accounts are not set up yet.'
    const { error } = await sb.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: location.origin + location.pathname },
    })
    return error?.message ?? null
  },
  async signOut() {
    await sb?.auth.signOut()
  },
  /** Credit XP to the league. Safe to call when offline or signed out. */
  async addXp(amount: number) {
    if (!sb || !state.session || amount <= 0) return
    const { error } = await sb.rpc('add_xp', { amount: Math.min(60, amount) })
    if (error) set({ error: error.message })
  },
  async league(): Promise<LeagueRow[] | string> {
    if (!sb) return 'Accounts are not set up yet.'
    const { data, error } = await sb.rpc('weekly_leaderboard')
    return error ? error.message : (data as LeagueRow[])
  },
}
