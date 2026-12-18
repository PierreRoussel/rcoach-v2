/**
 * Helpers purs du seed e2e coach ↔ athlète (audit P0-08).
 * Testés par src/lib/e2e/coach-seed.test.ts.
 */

export const E2E_PROGRAM_NAME = 'E2E — Programme coach'

export function nhostServiceUrl(service, subdomain, region) {
  if (subdomain === 'local') {
    return `https://local.${service}.local.nhost.run/v1`
  }
  return `https://${subdomain}.${service}.${region}.nhost.run/v1`
}

/** Lundi (YYYY-MM-DD) de la semaine de `date`, en heure locale. */
export function mondayOf(date) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12)
  copy.setDate(copy.getDate() - ((copy.getDay() + 6) % 7))
  return copy.toISOString().slice(0, 10)
}

/** Jour de la semaine au format programme (0 = lundi). */
export function programDayOfWeek(date) {
  return (date.getDay() + 6) % 7
}

export function buildE2eSnapshot({ templateId, exercise, capturedAt }) {
  return {
    version: 1,
    templateId,
    name: 'E2E — Séance du jour',
    defaultRestSeconds: 60,
    sessionMode: 'circuit',
    emomIntervalSeconds: null,
    emomTotalMinutes: null,
    capturedAt,
    exercises: [
      {
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        muscleGroup: exercise.muscle_group ?? null,
        equipment: exercise.equipment ?? null,
        sets: [0, 1].map(() => ({
          setType: 'normal',
          weightKg: 20,
          reps: 10,
          restSeconds: 60,
          durationSeconds: null,
          targetRpe: null,
        })),
      },
    ],
  }
}

/** Programme d'une semaine avec une séance aujourd'hui (rejouable : même nom). */
export function buildE2eProgram({ coachId, athleteId, today, snapshot, templateId = snapshot.templateId }) {
  return {
    coach_id: coachId,
    athlete_id: athleteId,
    name: E2E_PROGRAM_NAME,
    description: 'Programme généré par scripts/seed-e2e-coach.mjs',
    is_template: false,
    status: 'active',
    duration_weeks: 1,
    start_date: mondayOf(today),
    program_sessions: {
      data: [
        {
          week_index: 0,
          day_of_week: programDayOfWeek(today),
          sort_order: 0,
          workout_template_id: templateId,
          template_snapshot: snapshot,
        },
      ],
    },
  }
}

/**
 * Le seed est-il à jour pour `date` ? Vrai si une séance du programme tombe ce jour-là
 * (heure locale). Faux : seed périmé, à rejouer (`node scripts/seed-e2e-coach.mjs`).
 */
export function isE2eProgramScheduledOn(program, date) {
  if (!program?.start_date) return false
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).toDateString()
  return (program.program_sessions ?? []).some((session) => {
    const day = new Date(`${program.start_date}T12:00:00`)
    if (Number.isNaN(day.getTime())) return false
    day.setDate(day.getDate() + session.week_index * 7 + session.day_of_week)
    return day.toDateString() === target
  })
}
