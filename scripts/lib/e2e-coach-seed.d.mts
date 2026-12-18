export const E2E_PROGRAM_NAME: string
export function nhostServiceUrl(service: string, subdomain: string, region: string): string
export function mondayOf(date: Date): string
export function programDayOfWeek(date: Date): number
export function buildE2eSnapshot(input: {
  templateId: string
  exercise: { id: string; name: string; muscle_group?: string | null; equipment?: string | null }
  capturedAt: string
}): Record<string, unknown> & { version: 1; exercises: unknown[] }
export function buildE2eProgram(input: {
  coachId: string
  athleteId: string
  today: Date
  snapshot: unknown
  /** Défaut : `snapshot.templateId`. */
  templateId?: string
}): {
  coach_id: string
  athlete_id: string
  name: string
  status: string
  start_date: string
  program_sessions: {
    data: Array<{ week_index: number; day_of_week: number; workout_template_id: string }>
  }
}
export function isE2eProgramScheduledOn(
  program: {
    start_date?: string | null
    program_sessions?: Array<{ week_index: number; day_of_week: number }> | null
  } | null,
  date: Date,
): boolean
