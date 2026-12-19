import { game } from './store'

// Tiny synthesized sound effects with WebAudio: no audio files to download.
// Controlled only by the in-game mute toggle (saved with progress).

type Sound = 'tap' | 'correct' | 'wrong' | 'combo' | 'zap' | 'hit' | 'ko' | 'shield' | 'win' | 'rankup' | 'tick' | 'quest'

let ctx: AudioContext | null = null
function audio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', vol = 0.08, slideTo?: number) {
  const a = audio()
  if (!a) return
  const t = a.currentTime + start
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(a.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function noise(start: number, dur: number, vol = 0.12) {
  const a = audio()
  if (!a) return
  const t = a.currentTime + start
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
  const src = a.createBufferSource()
  const g = a.createGain()
  const f = a.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = 1800
  g.gain.value = vol
  src.buffer = buf
  src.connect(f).connect(g).connect(a.destination)
  src.start(t)
}

const SOUNDS: Record<Sound, () => void> = {
  tap: () => tone(660, 0, 0.04, 'square', 0.03),
  correct: () => {
    tone(523, 0, 0.09, 'square', 0.06)
    tone(784, 0.07, 0.14, 'square', 0.06)
  },
  wrong: () => {
    tone(196, 0, 0.18, 'sawtooth', 0.07, 110)
    noise(0, 0.12, 0.05)
  },
  combo: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, i * 0.05, 0.08, 'square', 0.05)),
  zap: () => tone(1400, 0, 0.18, 'sawtooth', 0.04, 300),
  hit: () => {
    noise(0, 0.15, 0.14)
    tone(180, 0, 0.15, 'square', 0.07, 60)
  },
  ko: () => {
    noise(0, 0.4, 0.18)
    tone(440, 0, 0.6, 'sawtooth', 0.07, 40)
    ;[523, 659, 784, 1047].forEach((f, i) => tone(f, 0.45 + i * 0.09, 0.2, 'square', 0.06))
  },
  shield: () => {
    tone(330, 0, 0.12, 'square', 0.07, 165)
    tone(247, 0.1, 0.2, 'square', 0.07, 98)
  },
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.16, 'square', 0.05)),
  rankup: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.08, 0.2, 'triangle', 0.08)),
  tick: () => tone(1200, 0, 0.03, 'square', 0.025),
  quest: () => [784, 988, 1175].forEach((f, i) => tone(f, i * 0.07, 0.12, 'triangle', 0.07)),
}

export const sfx = {
  play(s: Sound) {
    if (game.get().muted) return
    try {
      SOUNDS[s]()
    } catch {
      /* audio blocked: stay silent */
    }
  },
}
