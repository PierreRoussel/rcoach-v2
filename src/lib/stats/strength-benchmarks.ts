/** 1RM estimé (formule d'Epley), arrondi à 0,1 kg ; la charge elle-même pour une répétition. */
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (reps <= 1) {
    return weightKg
  }

  return Math.round(weightKg * (1 + reps / 30) * 10) / 10
}
