import './setup'
import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { districts } from '../src/content'
import { decisionLabs } from '../src/content/allLabs'
import { DECKS } from '../src/game/drills'
import { type Dict, type Lang, dirOf, isolate, setLanguage, t, tn } from '../src/i18n'
import { GAP, mapDecision, mapDistrict } from '../src/i18n/content'
import ar from '../src/i18n/ar'
import fr from '../src/i18n/fr'

// A string without a translation is not an error: the game shows it in English (npm run i18n counts them).
// These tests check that the translations that do exist cannot break a screen or a question.

const dicts: [Lang, Dict][] = [
  ['fr', fr],
  ['ar', ar],
]
const forms = (e: Dict[string]) => (typeof e === 'string' ? [e] : Object.values(e))
const placeholders = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort()
const unique = (list: string[]) => new Set(list).size === list.length

afterEach(() => setLanguage('en'))

for (const [lang, dict] of dicts) {
  test(`${lang}: no empty text, same placeholders and gaps as the English`, () => {
    for (const [en, entry] of Object.entries(dict))
      for (const s of forms(entry)) {
        assert.ok(s.trim(), `empty translation of "${en}"`)
        assert.equal(s.split(GAP).length, en.split(GAP).length, `gap lost: ${en}`)
        // A plural form may spell the number out ("one mission"), so it may drop {n} but not add anything.
        const extra = placeholders(s).filter((p) => !placeholders(en).includes(p))
        assert.deepEqual(extra, [], `unknown placeholder: ${en}`)
        if (typeof entry === 'string') assert.deepEqual(placeholders(s), placeholders(en), `placeholder lost: ${en}`)
      }
  })

  test(`${lang}: answers stay different from each other`, () => {
    setLanguage(lang, dict)
    for (const d of districts.map((x) => mapDistrict(x, (en) => t(en)))) {
      const all = d.lessons.flatMap((l) => l.challenges.map((c) => [l.id, c] as const))
      for (const [id, c] of all) {
        const where = `${id}: ${c.prompt}`
        if (c.type === 'mcq' || c.type === 'fill') assert.ok(unique(c.options), `duplicate options, ${where}`)
        if (c.type === 'order') assert.ok(unique(c.items), `duplicate items, ${where}`)
        if (c.type === 'match') {
          assert.ok(unique(c.pairs.map((p) => p[0])), `duplicate left side, ${where}`)
          assert.ok(unique(c.pairs.map((p) => p[1])), `duplicate right side, ${where}`)
        }
      }
    }
    for (const l of decisionLabs.map((x) => mapDecision(x, (en) => t(en))))
      for (const s of l.scenarios) assert.ok(unique(s.options.map((o) => o.text)), `duplicate options, ${l.id}: ${s.title}`)
    for (const deck of DECKS) assert.ok(unique(deck.facts.map((f) => t(f.ask))), `duplicate facts, ${deck.id}`)
  })

  test(`${lang}: commands the player has to type are never translated`, () => {
    setLanguage(lang, dict)
    for (const d of districts) {
      const translated = mapDistrict(d, (en) => t(en))
      d.lessons.forEach((l, i) =>
        l.challenges.forEach((c, j) => {
          const other = translated.lessons[i].challenges[j]
          if ('accept' in c && 'accept' in other) assert.deepEqual(other.accept, c.accept)
        }),
      )
    }
  })
}

test('a missing translation falls back to English', () => {
  setLanguage('fr', {})
  assert.equal(t('No such text {n}', { n: 3 }), 'No such text 3')
  assert.equal(tn(1, '{n} thing', '{n} things'), '1 thing')
  assert.equal(tn(4, '{n} thing', '{n} things'), '4 things')
})

test('plurals follow the rules of the language', () => {
  setLanguage('ar', { '{n} days': { one: 'يوم', two: 'يومان', few: '{n} أيام', many: '{n} يومًا', other: '{n} يوم' } })
  const plain = (n: number) => tn(n, '{n} day', '{n} days').replace(/[\u2066\u2069]/g, '')
  assert.deepEqual([1, 2, 5, 11, 100].map(plain), ['يوم', 'يومان', '5 أيام', '11 يومًا', '100 يوم'])
})

test('Arabic text keeps commands and addresses left to right', () => {
  assert.equal(isolate('اكتب ip route 0.0.0.0 0.0.0.0 الآن'), 'اكتب \u2066ip route 0.0.0.0 0.0.0.0\u2069 الآن')
  assert.equal(isolate('الشبكة 10.0.0.0/8، ثم OSPF.'), 'الشبكة \u206610.0.0.0/8\u2069، ثم \u2066OSPF\u2069.')
  assert.equal(dirOf('show ip route'), 'ltr')
  assert.equal(dirOf('اعرض show ip route'), 'rtl')
})
