/** Valeur intermédiaire d'un compteur animé (ease-out cubique), `progress` borné à [0, 1]. */
export function countUpValue(from: number, to: number, progress: number): number {
  const p = Math.min(Math.max(progress, 0), 1)
  const eased = 1 - (1 - p) ** 3
  return from + (to - from) * eased
}
