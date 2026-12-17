/**
 * P2-09 — « Clients à relancer » : clients actifs sans séance depuis N jours
 * (valeur propre à la page Analytics, absente du dashboard).
 */
export const CLIENT_INACTIVITY_DAYS = 7

export type AttentionClient = {
  athleteId: string
  name: string
  lastWorkoutAt: string | null
  daysSince: number | null
}

export function clientsNeedingAttention(
  clients: Array<{ athlete_id: string | null; status: string; invited_email?: string | null; athlete?: { display_name?: string | null } | null }>,
  /** Dernière séance par athlète (LIST_CLIENTS_LAST_WORKOUT) ; plusieurs lignes tolérées. */
  workouts: Array<{ started_at: string; user_id: string }>,
  now = new Date(),
  thresholdDays = CLIENT_INACTIVITY_DAYS,
): AttentionClient[] {
  const last = new Map<string, string>()
  for (const workout of workouts) {
    const previous = last.get(workout.user_id)
    if (!previous || workout.started_at > previous) last.set(workout.user_id, workout.started_at)
  }
  return clients
    .filter((client) => client.status === 'active' && client.athlete_id)
    .map((client) => {
      const lastWorkoutAt = last.get(client.athlete_id!) ?? null
      const daysSince = lastWorkoutAt
        ? Math.floor((now.getTime() - Date.parse(lastWorkoutAt)) / 86_400_000)
        : null
      return {
        athleteId: client.athlete_id!,
        name: client.athlete?.display_name ?? client.invited_email ?? 'Client',
        lastWorkoutAt,
        daysSince,
      }
    })
    .filter((client) => client.daysSince == null || client.daysSince >= thresholdDays)
    .sort((a, b) => (b.daysSince ?? Number.POSITIVE_INFINITY) - (a.daysSince ?? Number.POSITIVE_INFINITY))
}
