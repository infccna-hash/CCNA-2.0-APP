import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { type Dict, getLang, isRtl, preferredLang, setLanguage } from './i18n'

// Each dictionary is its own chunk, so players download only the language they use.
const DICTS: Record<'fr' | 'ar', () => Promise<{ default: Dict }>> = {
  fr: () => import('./i18n/fr'),
  ar: () => import('./i18n/ar'),
}

async function start() {
  const lang = preferredLang()
  if (lang !== 'en') {
    try {
      setLanguage(lang, (await DICTS[lang]()).default)
    } catch {
      /* offline and never downloaded: play in English this time */
    }
  }
  document.documentElement.lang = getLang()
  document.documentElement.dir = isRtl() ? 'rtl' : 'ltr'

  // Imported only now: the content and the labels are translated once, while these modules load.
  const { default: App } = await import('./App')
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

start()

if ('serviceWorker' in navigator && location.protocol === 'https:' && import.meta.env.MODE !== 'single') {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
