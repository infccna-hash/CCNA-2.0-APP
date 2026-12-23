import { t } from '../i18n'
import { useState } from 'react'
import type { Panel } from '../game/types'

/** Byte, the drone sidekick. */
export function Byte({ size = 64, mood = 'idle' }: { size?: number; mood?: 'idle' | 'happy' | 'sad' }) {
  const eye = mood === 'happy' ? '#39ff88' : mood === 'sad' ? '#ff4b5c' : '#00f0ff'
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="anim-float shrink-0" aria-label="Byte">
      <line x1="10" y1="18" x2="22" y2="24" stroke="#7a5cff" strokeWidth="3" />
      <line x1="54" y1="18" x2="42" y2="24" stroke="#7a5cff" strokeWidth="3" />
      <ellipse cx="10" cy="16" rx="8" ry="2.5" fill="#ff2bd6" opacity="0.8" />
      <ellipse cx="54" cy="16" rx="8" ry="2.5" fill="#ff2bd6" opacity="0.8" />
      <rect x="14" y="22" width="36" height="28" rx="10" fill="#1c0d3a" stroke="#7a5cff" strokeWidth="2.5" />
      <circle cx="32" cy="36" r="9" fill="#07020f" stroke={eye} strokeWidth="2.5" />
      {mood === 'happy' ? (
        <path d="M27 37 q5 -6 10 0" stroke={eye} strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : mood === 'sad' ? (
        <path d="M27 39 l10 -5 M27 34 l10 5" stroke={eye} strokeWidth="2.5" strokeLinecap="round" />
      ) : (
        <circle cx="32" cy="36" r="4" fill={eye} />
      )}
      <rect x="26" y="52" width="12" height="3" rx="1.5" fill="#00f0ff" opacity="0.6" />
    </svg>
  )
}

function Mara({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0" aria-label="Mara Voss">
      <rect width="64" height="64" rx="14" fill="#1a0b33" />
      <path d="M14 60 q18 -22 36 0" fill="#2a1650" />
      <path d="M18 30 q0 -18 14 -18 q14 0 14 18 l-2 10 h-24z" fill="#ff2bd6" />
      <ellipse cx="32" cy="32" rx="10" ry="12" fill="#c9a6ff" />
      <rect x="22" y="28" width="20" height="5" rx="2" fill="#00f0ff" />
      <path d="M28 40 h8" stroke="#5a2a7a" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function NullFace({ size = 64, hurt = false }: { size?: number; hurt?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={`shrink-0 ${hurt ? 'glitch' : 'anim-flicker'}`} aria-label="NULL">
      <rect width="64" height="64" rx="14" fill="#16020a" />
      <polygon points="32,6 58,32 32,58 6,32" fill="none" stroke="#ff4b5c" strokeWidth="3" />
      <rect x="18" y="26" width="10" height="6" fill="#ff4b5c" />
      <rect x="36" y="26" width="10" height="6" fill="#ff4b5c" />
      <path d="M22 42 h20" stroke="#ff4b5c" strokeWidth="3" strokeDasharray="3 2" />
    </svg>
  )
}

function Narrator({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0" aria-hidden>
      <rect width="64" height="64" rx="14" fill="#0d0620" />
      <rect x="12" y="34" width="8" height="22" fill="#2a1650" />
      <rect x="22" y="22" width="10" height="34" fill="#3b1d70" />
      <rect x="34" y="12" width="9" height="44" fill="#2a1650" />
      <rect x="45" y="28" width="8" height="28" fill="#3b1d70" />
      <rect x="25" y="26" width="2" height="2" fill="#f5ff00" />
      <rect x="37" y="18" width="2" height="2" fill="#00f0ff" />
      <rect x="37" y="30" width="2" height="2" fill="#ff2bd6" />
    </svg>
  )
}

const NAMES: Record<Panel['speaker'], string> = {
  mara: t('MARA VOSS'),
  byte: 'BYTE',
  null: 'NULL',
  narrator: '',
}
const COLORS: Record<Panel['speaker'], string> = {
  mara: 'text-pink',
  byte: 'text-cyan',
  null: 'text-ember',
  narrator: 'text-white/50',
}

export function Portrait({ speaker, size = 64 }: { speaker: Panel['speaker']; size?: number }) {
  if (speaker === 'byte') return <Byte size={size} />
  if (speaker === 'mara') return <Mara size={size} />
  if (speaker === 'null') return <NullFace size={size} />
  return <Narrator size={size} />
}

/** Comic-style cutscene: one panel at a time, tap to continue. */
export function Story({ panels, onDone, cta = t('Continue') }: { panels: Panel[]; onDone: () => void; cta?: string }) {
  const [i, setI] = useState(0)
  const last = i === panels.length - 1
  return (
    <div className="flex min-h-full flex-col justify-end gap-4 p-5 pb-8">
      <div className="flex-1" />
      {panels.slice(0, i + 1).map((q, k) => (
        <div
          key={k}
          className={`anim-pop flex items-start gap-3 rounded-2xl border-2 bg-panel/90 p-4 ${
            q.speaker === 'null' ? 'border-ember/60' : 'border-edge'
          } ${k < i ? 'opacity-50' : ''}`}
        >
          <Portrait speaker={q.speaker} size={k < i ? 40 : 56} />
          <div>
            {NAMES[q.speaker] && <div className={`font-display text-xs tracking-widest ${COLORS[q.speaker]}`}>{NAMES[q.speaker]}</div>}
            <p className={`mt-1 leading-relaxed ${q.speaker === 'null' ? 'text-ember' : q.speaker === 'narrator' ? 'italic text-white/70' : ''}`}>
              {q.text}
            </p>
          </div>
        </div>
      ))}
      <button className="neon-btn mt-2 bg-pink text-void" onClick={() => (last ? onDone() : setI(i + 1))}>
        {last ? cta : t('Next')}
      </button>
    </div>
  )
}
