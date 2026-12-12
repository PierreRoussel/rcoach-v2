/** Bump de charge marketing (ex. 140 → 142,5). */
export function bumpWeightKg(weightKg: number, stepKg = 2.5): number {
  return Math.round((weightKg + stepKg) * 10) / 10
}

export function formatWeightKg(weightKg: number): string {
  return Number.isInteger(weightKg) ? String(weightKg) : weightKg.toFixed(1).replace('.', ',')
}
