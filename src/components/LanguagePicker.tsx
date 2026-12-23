import { LANGS, READY, chooseLang, getLang } from '../i18n'

/** English, French or Arabic. Picking one reloads the page in that language; progress is untouched. */
export function LanguagePicker({ className = '' }: { className?: string }) {
  if (!READY) return null
  return (
    <div className={`flex justify-center gap-2 ${className}`} role="group" aria-label="Language">
      {LANGS.map((l) => {
        const on = l.id === getLang()
        return (
          <button
            key={l.id}
            lang={l.id}
            aria-pressed={on}
            onClick={() => !on && chooseLang(l.id)}
            className={`rounded-full border px-3 py-1 text-xs ${on ? 'border-cyan text-cyan' : 'border-edge text-white/60 hover:text-white'}`}
          >
            {l.name}
          </button>
        )
      })}
    </div>
  )
}
