// Interface and lesson text in English, French and Arabic.
//
// The English text in the source is the key: t('Check') looks up "Check" in the current language and
// falls back to English when there is no translation yet, so a new string never breaks the game.
// main.tsx loads the dictionary before it imports the app, so t() is also safe in module-level constants.
// Changing the language reloads the page.
//
// Not translated on purpose: IOS commands, console output and protocol names. The real exam and real
// routers use the English forms.

export type Lang = 'en' | 'fr' | 'ar'
/** A translation, or one form per plural category (see Intl.PluralRules). */
export type Entry = string | Partial<Record<Intl.LDMLPluralRule, string>>
export type Dict = Record<string, Entry>
type Params = Record<string, string | number>

export const LANGS: { id: Lang; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'fr', name: 'Français' },
  { id: 'ar', name: 'العربية' },
]

const KEY = 'neon-grid-lang'
const SAVE_KEY = 'neon-grid-save-v1'

let lang: Lang = 'en'
let dict: Dict = {}

export const getLang = () => lang
export const isRtl = () => lang === 'ar'

/** Called once at start-up, before the app is imported (and by the tests). */
export function setLanguage(l: Lang, d: Dict = {}) {
  lang = l
  dict = d
}

/** The saved choice. A brand-new player gets the browser's language; an existing save stays in English until changed. */
export function preferredLang(): Lang {
  const known = (l: string | null | undefined) => LANGS.find((x) => x.id === l)?.id
  try {
    const saved = known(localStorage.getItem(KEY))
    if (saved) return saved
    if (localStorage.getItem(SAVE_KEY)) return 'en'
  } catch {
    /* storage blocked: use the browser's language */
  }
  return known(typeof navigator === 'undefined' ? null : navigator.language?.slice(0, 2)) ?? 'en'
}

export function chooseLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l)
  } catch {
    /* ignore: the choice will not survive the reload */
  }
  location.reload()
}

const ARABIC = /[\u0600-\u06ff]/
const LRI = '\u2066' // start of a left-to-right run inside other text
const PDI = '\u2069' // end of it
// A run of Latin text, numbers and command punctuation, such as "ip route 0.0.0.0 0.0.0.0" or "/24".
const LTR_RUN = /[/+\-%$#~<[]*[A-Za-z0-9\u00c0-\u024f](?:[^\u0600-\u06ff\u2066\u2069\n«»،؛؟]*[A-Za-z0-9\u00c0-\u024f*%+#>\]])?(?:\((?:[^()\u0600-\u06ff]*)\))?/g

/** Keep commands, addresses and English terms in the right order inside Arabic text. */
export function isolate(text: string): string {
  if (!ARABIC.test(text)) return text && !text.startsWith(LRI) ? LRI + text + PDI : text
  return text.replace(LTR_RUN, (run) =>
    // Sentence and list punctuation belongs to the Arabic text around it.
    run
      .split(/([,.:;!?] +| \(|\) )/)
      .map((part, i) => (i % 2 || !part ? part : LRI + part + PDI))
      .join(''),
  )
}

/** Text direction of one block, for boxes that hold either a command or a sentence. */
export const dirOf = (text: string): 'ltr' | 'rtl' => (ARABIC.test(text) ? 'rtl' : 'ltr')

function fill(text: string, params?: Params) {
  return params ? text.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : text
}

const show = (text: string) => (lang === 'ar' ? isolate(text) : text)

/** Translate. {name} placeholders are filled from params. An entry with plural forms picks one by {n}. */
export function t(en: string, params?: Params): string {
  const hit = dict[en]
  const text = typeof hit === 'object' && typeof params?.n === 'number' ? hit[new Intl.PluralRules(lang).select(params.n)] : undefined
  return show(fill(text ?? (typeof hit === 'string' ? hit : (hit?.other ?? en)), params))
}

/** Translate a sentence with a count. The key is the "other" form; {n} is the count. */
export function tn(n: number, one: string, other: string, params?: Params): string {
  const hit = dict[other]
  const p = { n, ...params }
  if (hit === undefined) return show(fill(n === 1 ? one : other, p))
  if (typeof hit === 'string') return show(fill(hit, p))
  return show(fill(hit[new Intl.PluralRules(lang).select(n)] ?? hit.other ?? other, p))
}
