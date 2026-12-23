import './setup'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { encodeSave, game } from '../src/game/store'
import { theme } from '../src/game/theme'

const css = readFileSync('src/index.css', 'utf8')
const html = readFileSync('index.html', 'utf8')

/** The --color-* hex values set in the first block that starts with this selector. */
function tokens(start: string): Record<string, string> {
  const from = css.indexOf(start)
  assert.ok(from >= 0, start)
  const block = css.slice(from, css.indexOf('}', from))
  return Object.fromEntries([...block.matchAll(/--color-([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]))
}
const dark = tokens('@theme static {')
const light = tokens("[data-theme='light'] {")

function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test('dark is the default; the switch is remembered on the device and stays out of the save', () => {
  assert.equal(theme.get(), 'dark')
  theme.toggle()
  assert.equal(theme.get(), 'light')
  assert.equal(localStorage.getItem('neon-grid-theme'), 'light')
  assert.equal('theme' in game.get(), false)
  const code = encodeSave(game.get())
  theme.toggle()
  assert.equal(localStorage.getItem('neon-grid-theme'), 'dark')
  assert.equal(encodeSave(game.get()), code)
})

test('the script in index.html uses the same key and light toolbar colour', () => {
  assert.ok(html.includes("localStorage.getItem('neon-grid-theme') === 'light'"))
  assert.ok(html.includes(`content = '${light.void}'`))
  assert.ok(html.includes(`name="theme-color" content="${dark.void}"`))
})

test('light mode sets every colour token of the dark theme', () => {
  assert.deepEqual(Object.keys(dark).filter((k) => !light[k]), [])
})

test('every light text colour has at least 4.5:1 contrast on the page and on panels', () => {
  for (const name of ['white', 'cyan', 'pink', 'volt', 'acid', 'ember', 'orange', 'amber', 'violet', 'muted'])
    for (const bg of ['void', 'panel'])
      assert.ok(contrast(light[name], light[bg]) >= 4.5, `${name} on ${bg}: ${contrast(light[name], light[bg]).toFixed(2)}`)
})
