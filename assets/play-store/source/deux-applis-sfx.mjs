/**
 * Bruitages d'animation du Short « Une appli au lieu de deux » — synthétisés ici (aucun sample, aucun droit tiers).
 * Remplacent la musique : whoosh sur les coupes, pop sur les apparitions, impact sur les titres, tap, frappe clavier,
 * bip de scanner, ding de validation, feutre sur les entourages, carillon final.
 *
 * synthesizeSfx({ duration, events }) → Buffer WAV 44,1 kHz, 16 bits, stéréo.
 * events : [{ t: secondes, type: 'whoosh'|'pop'|'slam'|'tap'|'type'|'beep'|'ding'|'scribble'|'chime'|'swoosh', … }]
 */
const SR = 44100

/** Générateur pseudo-aléatoire déterministe (rendu reproductible). */
function createRandom(seed = 20261218) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

/** Passe-bande RBJ (biquad), coefficients recalculables à la volée pour les balayages. */
function createBandpass() {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  let b0 = 0, b2 = 0, a1 = 0, a2 = 0
  return {
    set(freq, q) {
      const w = (2 * Math.PI * Math.min(freq, SR * 0.45)) / SR
      const alpha = Math.sin(w) / (2 * q)
      const a0 = 1 + alpha
      b0 = alpha / a0
      b2 = -alpha / a0
      a1 = (-2 * Math.cos(w)) / a0
      a2 = (1 - alpha) / a0
    },
    run(x) {
      const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2
      x2 = x1; x1 = x; y2 = y1; y1 = y
      return y
    },
  }
}

export function synthesizeSfx({ duration, events }) {
  const length = Math.ceil(duration * SR)
  const L = new Float32Array(length)
  const R = new Float32Array(length)
  const random = createRandom()
  const noise = () => random() * 2 - 1

  /** Ajoute un son : fn(tempsLocal, indice) → [gauche, droite] ou valeur mono. */
  const add = (start, dur, fn) => {
    const from = Math.max(0, Math.round(start * SR))
    const to = Math.min(length, from + Math.round(dur * SR))
    for (let i = from; i < to; i += 1) {
      const out = fn((i - from) / SR, i - from)
      if (Array.isArray(out)) { L[i] += out[0]; R[i] += out[1] } else { L[i] += out; R[i] += out }
    }
  }

  const sounds = {
    /** Souffle filtré qui balaie le spectre et traverse la stéréo (coupe / panoramique filé). */
    whoosh({ t, dur = 0.34, up = true, gain = 0.55 }) {
      const bp = createBandpass()
      add(t - dur * 0.6, dur, (x, i) => {
        const p = x / dur
        if (i % 32 === 0) bp.set(up ? 300 + 4200 * p * p : 4500 - 4000 * p, 1.4)
        const env = Math.sin(Math.PI * p) ** 2
        const s = bp.run(noise()) * env * gain * 2.2
        const pan = up ? p : 1 - p
        return [s * (1 - pan * 0.7), s * (0.3 + pan * 0.7)]
      })
    },
    /** Pop d'apparition : sinus à chute de hauteur + petit clic. */
    pop({ t, f = 820, gain = 0.5 }) {
      let phase = 0
      add(t, 0.12, (x) => {
        phase += (2 * Math.PI * f * (0.45 + 0.55 * Math.exp(-x * 45))) / SR
        const click = x < 0.002 ? noise() * 0.6 : 0
        return (Math.sin(phase) * Math.exp(-x * 32) + click) * gain
      })
    },
    /** Impact grave (titre qui tombe) : sinus 150 → 45 Hz + bruit sourd. */
    slam({ t, gain = 0.8 }) {
      let phase = 0
      const bp = createBandpass(); bp.set(180, 0.8)
      add(t, 0.32, (x) => {
        phase += (2 * Math.PI * (45 + 105 * Math.exp(-x * 22))) / SR
        return (Math.sin(phase) * Math.exp(-x * 11) + bp.run(noise()) * Math.exp(-x * 40) * 1.6) * gain
      })
    },
    /** Tap sur l'écran : clic sec. */
    tap({ t, gain = 0.45 }) {
      const bp = createBandpass(); bp.set(2600, 1.2)
      add(t, 0.05, (x) => (bp.run(noise()) * 2.5 + Math.sin(2 * Math.PI * 1500 * x) * 0.4) * Math.exp(-x * 120) * gain)
    },
    /** Frappe au clavier du téléphone : clics irréguliers sur une durée. */
    type({ t, dur, gain = 0.32 }) {
      let at = t
      while (at < t + dur) {
        const start = at
        const bp = createBandpass(); bp.set(3000 + random() * 2500, 2)
        const g = gain * (0.6 + random() * 0.4)
        add(start, 0.03, (x) => (bp.run(noise()) * 2 + Math.sin(2 * Math.PI * 380 * x) * 0.25) * Math.exp(-x * 220) * g)
        at += 0.055 + random() * 0.05
      }
    },
    /** Bip de lecteur de code-barres. */
    beep({ t, gain = 0.32 }) {
      add(t, 0.14, (x) => {
        const env = Math.min(1, x / 0.004) * (x > 0.12 ? Math.max(0, 1 - (x - 0.12) / 0.02) : 1)
        return (Math.sin(2 * Math.PI * 1950 * x) + 0.18 * Math.sin(2 * Math.PI * 3900 * x)) * env * gain
      })
    },
    /** Ding de validation (cloche : partiels inharmoniques). */
    ding({ t, f = 1318, gain = 0.28 }) {
      add(t, 0.7, (x) =>
        (Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 6) +
          0.5 * Math.sin(2 * Math.PI * f * 2.76 * x) * Math.exp(-x * 11) +
          0.25 * Math.sin(2 * Math.PI * f * 5.4 * x) * Math.exp(-x * 18)) * gain * Math.min(1, x / 0.003))
    },
    /** Feutre sur papier (entourage dessiné). */
    scribble({ t, dur = 0.35, gain = 0.4 }) {
      const bp = createBandpass(); bp.set(1700, 0.9)
      add(t, dur, (x) => {
        const strokes = 0.55 + 0.45 * Math.sin(2 * Math.PI * 9 * x) ** 2
        const env = Math.sin(Math.PI * (x / dur)) ** 0.6
        return bp.run(noise()) * strokes * env * gain * 1.8
      })
    },
    /** Glissement court (écran qui change). */
    swoosh({ t, gain = 0.35 }) {
      sounds.whoosh({ t: t + 0.1, dur: 0.18, up: false, gain })
    },
    /** Carillon final (do–mi–sol aigus). */
    chime({ t, gain = 0.22 }) {
      ;[1046.5, 1318.5, 1568].forEach((f, k) => sounds.ding({ t: t + k * 0.09, f, gain }))
    },
  }

  for (const event of events) sounds[event.type](event)

  // Léger écrêtage doux, puis crête ramenée à −6 dBFS.
  let peak = 0
  for (let i = 0; i < length; i += 1) {
    L[i] = Math.tanh(L[i]); R[i] = Math.tanh(R[i])
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]))
  }
  const scale = peak > 0 ? 0.5 / peak : 1
  const data = Buffer.alloc(length * 4)
  for (let i = 0; i < length; i += 1) {
    data.writeInt16LE(Math.round(L[i] * scale * 32767), i * 4)
    data.writeInt16LE(Math.round(R[i] * scale * 32767), i * 4 + 2)
  }
  const header = Buffer.alloc(44)
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8)
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22)
  header.writeUInt32LE(SR, 24); header.writeUInt32LE(SR * 4, 28); header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34)
  header.write('data', 36); header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}
