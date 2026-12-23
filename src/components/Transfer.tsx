import { t } from '../i18n'
import { useState } from 'react'
import { decodeSave, encodeSave, game, mergeSaves, rankFor, useGame } from '../game/store'
import { Byte } from './Characters'
import { Shell } from './LessonPlayer'

/** Move progress between devices with a copy-and-paste code. No account or server. */
export function Transfer({ onBack }: { onBack: () => void }) {
  const save = useGame()
  const code = encodeSave(save)
  const [copied, setCopied] = useState(false)
  const [input, setInput] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setMsg({ ok: false, text: t('Copy was blocked. Select the code and copy it by hand.') })
    }
  }

  const restore = () => {
    const other = decodeSave(input)
    if (typeof other === 'string') return setMsg({ ok: false, text: other })
    const merged = mergeSaves(game.get(), other)
    game.load(merged)
    setInput('')
    setMsg({
      ok: true,
      text: t(
        'Loaded. {name} is a {rank} with {xp} XP. Missions, bosses, hearts and streak: the best of both devices was kept. The runner name comes from the save with more XP.',
        { name: merged.callsign || t('Runner'), rank: rankFor(merged.xp).name, xp: merged.xp },
      ),
    })
  }

  return (
    <Shell onExit={onBack}>
      <div className="text-center">
        <div className="text-xs tracking-[0.3em] text-white/40">{t('DATA COURIER')}</div>
        <h1 className="font-display text-2xl text-volt glow-volt">{t('MOVE MY PROGRESS')}</h1>
      </div>
      <div className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-edge bg-panel p-4">
        <Byte size={48} />
        <p className="text-sm">
          {t('Your progress lives on this device. To play somewhere else, copy this code and paste it there. Nothing is lost: the best of both devices is kept.')}
        </p>
      </div>

      <h2 className="mt-6 mb-2 font-display text-sm text-cyan">1 · {t('Your code')}</h2>
      <textarea
        readOnly
        value={code}
        onFocus={(e) => e.currentTarget.select()}
        rows={4}
        dir="ltr"
        className="w-full resize-none rounded-xl border-2 border-edge bg-black p-3 text-xs break-all text-acid outline-none"
        aria-label={t('Your transfer code')}
      />
      <button className="neon-btn mt-3 w-full bg-cyan text-void" onClick={copy}>
        {copied ? t('Copied') : t('Copy code')}
      </button>

      <h2 className="mt-8 mb-2 font-display text-sm text-pink">2 · {t('Paste a code from another device')}</h2>
      <textarea
        value={input}
        onChange={(e) => {
          setInput(e.target.value)
          setMsg(null)
        }}
        rows={4}
        dir="ltr"
        placeholder="NG1-…"
        className="w-full resize-none rounded-xl border-2 border-edge bg-panel p-3 text-xs break-all text-white outline-none focus:border-pink"
        aria-label={t('Paste a transfer code')}
      />
      <button className="neon-btn mt-3 w-full bg-pink text-void" disabled={!input.trim()} onClick={restore}>
        {t('Load progress')}
      </button>
      {msg && <p className={`mt-3 text-sm ${msg.ok ? 'text-acid' : 'text-ember'}`}>{msg.text}</p>}
    </Shell>
  )
}
