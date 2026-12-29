import { DEFAULT_EFFORT_K, scoreOn21 } from '@/lib/workout/recap-metrics'

/**
 * Effort sur 21 sans montre : minutes × ressenti / 2. Une heure à 6 sur 10 vaut 180 points,
 * l'ordre de grandeur du calcul cardio de la musculation : les sports se comparent entre eux.
 */
export function activityEffort(seconds: number, perceivedEffort: number | null | undefined): number | null {
  if (!perceivedEffort || seconds <= 0) return null
  return scoreOn21((seconds / 60) * perceivedEffort * 0.5, DEFAULT_EFFORT_K)
}

const WORDS = [
  'Repos',
  'Très facile',
  'Facile',
  'Tranquille',
  'Soutenu',
  'Assez dur',
  'Dur',
  'Très dur',
  'Presque à fond',
  'À fond',
] as const

export function perceivedEffortWord(value: number): string {
  return WORDS[value - 1] ?? ''
}
