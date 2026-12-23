import { t } from '../i18n'
import { LanguagePicker } from './LanguagePicker'
import { useState } from 'react'
import type { Panel } from '../game/types'
import { Byte, Story } from './Characters'

const OPENING: Panel[] = [
  { speaker: 'narrator', text: t('Neon Grid, 2089. Forty million people. One network. At 03:14 the whole city went dark.') },
  { speaker: 'null', text: t('I AM NULL. YOUR ROUTES ARE MINE. YOUR SWITCHES ARE MINE. YOUR CITY IS MINE.') },
  { speaker: 'mara', text: t('NULL is a rogue AI. It scrambled every link in the city. We need runners who understand networks. Real ones.') },
  { speaker: 'mara', text: t('I lead the Packet Collective. Pass our trials, district by district, and you will be ready for anything. Even the CCNA.') },
  { speaker: 'byte', text: t('Hi. I am Byte, your drone. I will help. I will also judge you. Mostly help.') },
]

export function Intro({ onDone }: { onDone: (callsign: string) => void }) {
  const [phase, setPhase] = useState<'title' | 'story' | 'name'>('title')
  const [name, setName] = useState('')

  if (phase === 'title') {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center">
        <div className="text-xs tracking-[0.5em] text-white/40">{t('THE PACKET COLLECTIVE PRESENTS')}</div>
        <h1 className="font-display text-5xl leading-tight font-extrabold">
          <span className="glitch-text block text-cyan glow-cyan" data-text="NEON">
            NEON
          </span>
          <span className="glitch-text block text-pink glow-pink" data-text="GRID">
            GRID
          </span>
        </h1>
        <p className="max-w-xs text-white/60">{t('Take back a city from a rogue AI. Learn the CCNA without noticing.')}</p>
        <Byte size={96} />
        <button className="neon-btn w-full max-w-xs bg-cyan text-void" onClick={() => setPhase('story')}>
          {t('Start')}
        </button>
        <LanguagePicker />
      </div>
    )
  }

  if (phase === 'story') {
    return (
      <div className="mx-auto min-h-full max-w-lg">
        <Story panels={OPENING} onDone={() => setPhase('name')} cta={t('Join the Collective')} />
      </div>
    )
  }

  const clean = name.trim().slice(0, 16)
  return (
    <form
      className="mx-auto flex min-h-full max-w-sm flex-col justify-center gap-5 p-6"
      onSubmit={(e) => {
        e.preventDefault()
        if (clean) onDone(clean)
      }}
    >
      <Byte size={72} />
      <p className="text-lg">{t('Every runner needs a callsign. What do we call you?')}</p>
      <input
        autoFocus
        value={name}
        maxLength={16}
        onChange={(e) => setName(e.target.value)}
        placeholder={t('e.g. ZeroCool')}
        className="rounded-xl border-2 border-edge bg-panel p-4 text-xl text-cyan outline-none focus:border-cyan"
        aria-label={t('Callsign')}
      />
      <button className="neon-btn bg-pink text-void" disabled={!clean}>
        {t('Enter the grid')}
      </button>
    </form>
  )
}
