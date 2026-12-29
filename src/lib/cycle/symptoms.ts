export const NOTHING_TO_REPORT = 'Rien à signaler'
export const SYMPTOMS = ['Crampes', 'Fatigue', 'Mal de tête', 'Mauvais sommeil', 'Plus faim', 'Ventre gonflé', NOTHING_TO_REPORT]

/** « Rien à signaler » et les autres notes s'excluent. */
export function toggleSymptom(chosen: string[], name: string): string[] {
  if (chosen.includes(name)) return chosen.filter((symptom) => symptom !== name)
  return name === NOTHING_TO_REPORT ? [name] : [...chosen.filter((symptom) => symptom !== NOTHING_TO_REPORT), name]
}
