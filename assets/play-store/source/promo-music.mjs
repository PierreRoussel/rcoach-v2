/**
 * Musique de la vidéo promo — synthétisée ici (aucun sample, aucun droit tiers).
 * House légère à 120 BPM en La mineur (Am – F – C – G), calée sur le montage :
 * montée pendant l’intro, impact à chaque changement de scène, accord final tenu.
 *
 * Usage direct : node assets/play-store/source/promo-music.mjs [sortie.wav]
 */
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SAMPLE_RATE = 44100
export const BPM = 120
export const BEAT = 60 / BPM

/** Générateur pseudo-aléatoire déterministe (bruit blanc reproductible). */
function createNoise(seed = 20261217) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2147483648 - 1
  }
}

const midiToHz = (note) => 440 * 2 ** ((note - 69) / 12)

/** Am, F, C, G — une mesure chacun. Notes MIDI : basse puis accord. */
const CHORDS = [
  { bass: 45, notes: [57, 60, 64, 69] },
  { bass: 41, notes: [57, 60, 65, 69] },
  { bass: 48, notes: [55, 60, 64, 67] },
  { bass: 43, notes: [55, 59, 62, 67] },
]

/**
 * @param {{ duration: number, drop: number, hits: number[], finalHit: number }} cues
 *   drop : début du rythme complet ; hits : changements de scène ; finalHit : accord final.
 */
export function synthesizeMusic({ duration, drop, hits, finalHit }) {
  const length = Math.ceil(duration * SAMPLE_RATE)
  const left = new Float32Array(length)
  const right = new Float32Array(length)
  const noise = createNoise()

  const add = (startSeconds, seconds, sampleAt, pan = 0) => {
    const from = Math.max(0, Math.round(startSeconds * SAMPLE_RATE))
    const to = Math.min(length, from + Math.round(seconds * SAMPLE_RATE))
    const gainL = Math.cos(((pan + 1) * Math.PI) / 4)
    const gainR = Math.sin(((pan + 1) * Math.PI) / 4)
    for (let i = from; i < to; i += 1) {
      const value = sampleAt((i - from) / SAMPLE_RATE)
      left[i] += value * gainL
      right[i] += value * gainR
    }
  }

  /** Bruit filtré (passe-haut puis passe-bas à un pôle), enveloppe fournie. */
  const noiseBurst = (start, seconds, { highpass, lowpass, envelope, gain, pan = 0 }) => {
    let hp = 0
    let previous = 0
    let lp = 0
    add(start, seconds, (t) => {
      const white = noise()
      const hpCoeff = Math.exp((-2 * Math.PI * (typeof highpass === 'function' ? highpass(t) : highpass)) / SAMPLE_RATE)
      hp = hpCoeff * (hp + white - previous)
      previous = white
      const lpCoeff = 1 - Math.exp((-2 * Math.PI * lowpass) / SAMPLE_RATE)
      lp += lpCoeff * (hp - lp)
      return lp * envelope(t) * gain
    }, pan)
  }

  const kick = (start, gain = 1) => {
    let phase = 0
    add(start, 0.32, (t) => {
      const frequency = 46 + 118 * Math.exp(-t * 34)
      phase += (2 * Math.PI * frequency) / SAMPLE_RATE
      const click = t < 0.004 ? (1 - t / 0.004) * 0.5 : 0
      return (Math.sin(phase) * Math.exp(-t * 9) + click) * 0.85 * gain
    })
  }
  const clap = (start) => {
    for (const offset of [0, 0.011, 0.023]) {
      noiseBurst(start + offset, 0.2, { highpass: 900, lowpass: 5200, gain: 0.5, envelope: (t) => Math.exp(-t * 26) })
    }
  }
  const hat = (start, open, gain, pan) =>
    noiseBurst(start, open ? 0.16 : 0.05, {
      highpass: 7000, lowpass: 14000, gain, pan, envelope: (t) => Math.exp(-t * (open ? 22 : 90)),
    })

  /** Onde riche bornée (saturation douce d’une somme d’harmoniques). */
  const rich = (phase, drive) => Math.tanh(drive * (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.3 * Math.sin(3 * phase)))

  const bass = (start, seconds, note) => {
    const frequency = midiToHz(note)
    add(start, seconds, (t) => {
      const envelope = Math.min(1, t / 0.006) * Math.exp(-t * 5) * Math.min(1, (seconds - t) / 0.02)
      return rich(2 * Math.PI * frequency * t, 1.6) * envelope * 0.42
    })
  }
  const pluck = (start, note, gain, pan) => {
    const frequency = midiToHz(note)
    add(start, 0.42, (t) => {
      const envelope = Math.min(1, t / 0.003) * Math.exp(-t * 11)
      const phase = 2 * Math.PI * frequency * t
      // Triangle + un peu de brillance qui s’éteint vite (filtre simulé).
      const tone = Math.asin(Math.sin(phase)) * 0.64 + Math.sin(2 * phase) * 0.25 * Math.exp(-t * 20)
      return tone * envelope * gain
    }, pan)
  }
  const pad = (start, seconds, notes, gain) => {
    for (const [index, note] of notes.entries()) {
      for (const detune of [-0.06, 0.06]) {
        const frequency = midiToHz(note + detune)
        add(start, seconds, (t) => {
          const envelope = Math.min(1, t / 0.08) * Math.min(1, (seconds - t) / 0.25)
          const phase = 2 * Math.PI * frequency * t
          return (Math.sin(phase) + 0.35 * Math.sin(2 * phase) + 0.15 * Math.sin(3 * phase)) * envelope * gain
        }, detune < 0 ? -0.5 + index * 0.1 : 0.5 - index * 0.1)
      }
    }
  }
  const riser = (end, seconds, gain) =>
    noiseBurst(end - seconds, seconds, {
      highpass: (t) => 400 + 6500 * (t / seconds) ** 2, lowpass: 12000, gain,
      envelope: (t) => (t / seconds) ** 2.2,
    })
  const impact = (start, gain = 1) => {
    noiseBurst(start, 1.1, { highpass: 2500, lowpass: 11000, gain: 0.34 * gain, envelope: (t) => Math.exp(-t * 3.6) })
    let phase = 0
    add(start, 0.9, (t) => {
      phase += (2 * Math.PI * (38 + 60 * Math.exp(-t * 12))) / SAMPLE_RATE
      return Math.sin(phase) * Math.exp(-t * 4.5) * 0.6 * gain
    })
  }

  /* ----- Arrangement ----- */
  const beatsBeforeDrop = Math.round(drop / BEAT)
  const grooveEnd = finalHit // le rythme s’arrête sur l’accord final
  const kickTimes = []

  // Intro : nappe filtrée, charleys qui s’accélèrent, montée vers le drop.
  pad(0, drop, CHORDS[3].notes, 0.03)
  for (let step = 0; step < beatsBeforeDrop * 4; step += 1) {
    const progress = step / (beatsBeforeDrop * 4)
    if (step % 2 === 0 || progress > 0.5) hat(step * (BEAT / 4), false, 0.08 + 0.2 * progress, step % 2 ? 0.3 : -0.3)
  }
  for (let beat = 0; beat < beatsBeforeDrop; beat += 1) {
    pluck(beat * BEAT, CHORDS[3].notes[beat % 4] + 12, 0.16, beat % 2 ? 0.4 : -0.4)
  }
  riser(drop, Math.min(drop, 1.6), 0.4)

  // Groove : une mesure par accord, de `drop` à l’accord final.
  const bars = Math.round((grooveEnd - drop) / (BEAT * 4))
  for (let bar = 0; bar < bars; bar += 1) {
    const barStart = drop + bar * BEAT * 4
    const chord = CHORDS[bar % CHORDS.length]
    pad(barStart, BEAT * 4, chord.notes, 0.036)
    for (let beat = 0; beat < 4; beat += 1) {
      const beatStart = barStart + beat * BEAT
      kick(beatStart)
      kickTimes.push(beatStart)
      if (beat % 2 === 1) clap(beatStart)
      hat(beatStart + BEAT / 2, true, 0.26, 0.15)
      hat(beatStart + BEAT / 4, false, 0.1, -0.35)
      hat(beatStart + (3 * BEAT) / 4, false, 0.12, 0.35)
      // Basse à contretemps (laisse la place au kick).
      bass(beatStart + BEAT / 2, BEAT * 0.42, chord.bass)
      if (beat === 3) bass(beatStart + (3 * BEAT) / 4, BEAT * 0.22, chord.bass + 12)
    }
    // Arpège en doubles croches, ping-pong gauche/droite, avec écho.
    for (let step = 0; step < 16; step += 1) {
      const pattern = [0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2]
      const note = chord.notes[pattern[step]] + 12
      const time = barStart + step * (BEAT / 4)
      const accent = step % 4 === 0 ? 1.25 : 1
      pluck(time, note, 0.15 * accent, step % 2 ? 0.55 : -0.55)
      pluck(time + BEAT * 0.75, note, 0.055, step % 2 ? -0.7 : 0.7)
    }
  }

  // Impacts sur les coupes, précédés d’une courte montée.
  for (const hit of hits) {
    impact(hit, hit === drop ? 1.15 : 0.8)
    if (hit > drop) riser(hit, 0.5, 0.26)
  }

  // Final : accord de Do majeur tenu, puis silence.
  riser(finalHit, 0.75, 0.3)
  impact(finalHit, 1.1)
  kick(finalHit)
  kickTimes.push(finalHit)
  pad(finalHit, duration - finalHit, [48, 55, 60, 64, 67, 72], 0.05)
  for (const [index, note] of [72, 76, 79, 84].entries()) pluck(finalHit + index * 0.06, note, 0.2, index % 2 ? 0.4 : -0.4)

  /* ----- Mixage ----- */
  // Pompage : tout baisse brièvement sur chaque kick (hors kick lui-même, déjà sommé — effet global léger).
  const duck = new Float32Array(length).fill(1)
  for (const time of kickTimes) {
    const from = Math.round(time * SAMPLE_RATE)
    const span = Math.round(0.22 * SAMPLE_RATE)
    for (let i = 0; i < span && from + i < length; i += 1) {
      const amount = 0.22 * (1 - i / span) ** 2
      duck[from + i] = Math.min(duck[from + i], 1 - amount)
    }
  }
  const fadeOut = 1.3
  let peak = 0
  for (let i = 0; i < length; i += 1) {
    const t = i / SAMPLE_RATE
    const fade = Math.min(1, t / 0.02) * Math.min(1, Math.max(0, (duration - t) / fadeOut))
    left[i] = Math.tanh(left[i] * duck[i] * 1.15) * fade
    right[i] = Math.tanh(right[i] * duck[i] * 1.15) * fade
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
  }
  const gain = peak > 0 ? 0.89 / peak : 1

  /* ----- WAV PCM 16 bits stéréo ----- */
  const data = Buffer.alloc(length * 4)
  for (let i = 0; i < length; i += 1) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i] * gain)) * 32767), i * 4)
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i] * gain)) * 32767), i * 4 + 2)
  }
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(2, 22)
  header.writeUInt32LE(SAMPLE_RATE, 24)
  header.writeUInt32LE(SAMPLE_RATE * 4, 28)
  header.writeUInt16LE(4, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out =
    process.argv[2] ??
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../video/rcoach-promo-music.wav')
  await writeFile(out, synthesizeMusic({ duration: 22, drop: 2, hits: [2, 6, 10, 14, 18], finalHit: 20 }))
  console.log('wrote', out)
}
