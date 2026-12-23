import { t } from '../i18n'
import { useEffect, useRef } from 'react'
import { Byte } from './Characters'

/** Bottom sheet shown after each answer, like Duolingo's. */
export function Feedback({
  ok,
  quip,
  answer,
  explain,
  onNext,
  nextLabel = t('Continue'),
}: {
  ok: boolean
  quip: string
  answer?: string
  explain: string
  onNext: () => void
  nextLabel?: string
}) {
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => btn.current?.focus(), [])
  return (
    <div
      className={`anim-rise fixed inset-x-0 bottom-0 z-30 border-t-2 px-5 pt-4 pb-[max(env(safe-area-inset-bottom),1.25rem)] ${
        ok ? 'border-acid bg-acid-deep' : 'border-ember bg-ember-deep'
      }`}
      role="status"
    >
      <div className="mx-auto max-w-lg">
        <div className="flex items-start gap-3">
          <span className={ok ? 'anim-hop' : 'anim-droop'}>
            <Byte size={48} mood={ok ? 'happy' : 'sad'} />
          </span>
          <div className="min-w-0">
            <div className={`font-display text-lg ${ok ? 'text-acid' : 'text-ember'}`}>{ok ? t('Correct') : t('Wrong')}</div>
            <div className="text-sm text-white/70">“{quip}”</div>
          </div>
        </div>
        {!ok && answer && (
          <div className="mt-3 text-sm">
            <span className="text-white/50">{t('Answer:')} </span>
            <span className="text-acid">{answer}</span>
          </div>
        )}
        <p className="mt-2 text-sm leading-relaxed text-white/80">{explain}</p>
        <button
          ref={btn}
          className={`neon-btn mt-4 w-full text-void ${ok ? 'bg-acid' : 'bg-ember'}`}
          onClick={onNext}
        >
          {nextLabel}
        </button>
      </div>
    </div>
  )
}
