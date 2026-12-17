/**
 * RS-P1-06 — bornes de saisie des séries (mêmes bornes que la normalisation à l'envoi,
 * pour que la valeur affichée soit la valeur enregistrée).
 */
export const SET_WEIGHT_MAX_KG = 9999.99
export const SET_REPS_MAX = 999
export const SET_DURATION_MAX_SECONDS = 36_000

export type ParsedInput = { value: number | null; error: string | null }

/** Poids 0–9999,99 kg, virgule acceptée, 2 décimales max. Vide → null sans erreur. */
export function parseWeightInput(raw: string): ParsedInput {
  const text = raw.trim().replace(',', '.')
  if (!text) return { value: null, error: null }
  if (!/^\d+(\.\d*)?$/.test(text)) {
    return { value: null, error: text.startsWith('-') ? 'Poids négatif impossible.' : 'Poids invalide.' }
  }
  const value = Number(text)
  if (!Number.isFinite(value)) return { value: null, error: 'Poids invalide.' }
  if (value > SET_WEIGHT_MAX_KG) return { value: null, error: `Maximum ${SET_WEIGHT_MAX_KG} kg.` }
  if (/\.\d{3,}$/.test(text)) return { value: null, error: '2 décimales maximum.' }
  return { value, error: null }
}

/** Répétitions entières 0–999. */
export function parseRepsInput(raw: string): ParsedInput {
  const text = raw.trim()
  if (!text) return { value: null, error: null }
  if (!/^\d+$/.test(text)) return { value: null, error: 'Nombre entier de répétitions.' }
  const value = Number(text)
  if (value > SET_REPS_MAX) return { value: null, error: `Maximum ${SET_REPS_MAX} répétitions.` }
  return { value, error: null }
}

/** RPE 1–10 (demi-points acceptés). */
export function parseRpeInput(raw: string): ParsedInput {
  const text = raw.trim().replace(',', '.')
  if (!text) return { value: null, error: null }
  const value = Number(text)
  if (!Number.isFinite(value) || value < 1 || value > 10 || Math.round(value * 2) !== value * 2) {
    return { value: null, error: 'RPE entre 1 et 10.' }
  }
  return { value, error: null }
}

/** Durée bornée à 10 h (même borne que le schéma). */
export function boundDurationSeconds(seconds: number | null): ParsedInput {
  if (seconds == null) return { value: null, error: null }
  if (seconds > SET_DURATION_MAX_SECONDS) return { value: null, error: 'Maximum 10 h.' }
  return { value: seconds, error: null }
}
