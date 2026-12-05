export const CALORIE_TARGET_MIN = 800
export const CALORIE_TARGET_MAX = 6000
export const TEMPLATE_MAX_EXERCISES = 40
export const TEMPLATE_MAX_SETS_PER_EXERCISE = 20

export function assertCalorieTarget(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new BoundsError(400, 'Objectif kcal invalide.')
  }
  const rounded = Math.round(value)
  if (rounded < CALORIE_TARGET_MIN || rounded > CALORIE_TARGET_MAX) {
    throw new BoundsError(
      400,
      `Objectif kcal hors bornes (${CALORIE_TARGET_MIN}–${CALORIE_TARGET_MAX}).`,
    )
  }
  return rounded
}

export function assertDeadlineIso(value: unknown, now = new Date()): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new BoundsError(400, 'Date d’échéance invalide.')
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    throw new BoundsError(400, 'Date d’échéance invalide.')
  }
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)
  if (parsed.getTime() < startOfToday.getTime()) {
    throw new BoundsError(400, 'L’échéance doit être aujourd’hui ou plus tard.')
  }
  return parsed.toISOString()
}

export class BoundsError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message)
    this.name = 'BoundsError'
  }
}
