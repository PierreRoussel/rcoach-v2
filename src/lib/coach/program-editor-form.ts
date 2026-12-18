import type { ProgramSessionSlotInput } from './program-builder'
import type { ProgramTemplateSnapshot } from './program-snapshot'

/** En-tête d'un programme client (nom, client, durée, date de début). */
export type ProgramHeaderValues = {
  name: string
  athleteId: string
  durationWeeks: number
  startDate: string
}

const HEADER_FIELD_LABELS: Record<keyof ProgramHeaderValues, string> = {
  name: 'nom',
  athleteId: 'client',
  durationWeeks: 'durée',
  startDate: 'date de début',
}

/** Erreur du champ Nom, affichée sous le champ (et non en haut de page après coup). */
export function programNameError(name: string): string | null {
  return name.trim() ? null : 'Donnez un nom au programme.'
}

/** Champs de l'en-tête modifiés depuis le dernier enregistrement, dans l'ordre de l'écran. */
export function changedProgramHeaderFields(
  initial: ProgramHeaderValues,
  values: ProgramHeaderValues,
): Array<keyof ProgramHeaderValues> {
  return (Object.keys(HEADER_FIELD_LABELS) as Array<keyof ProgramHeaderValues>).filter((field) =>
    field === 'name'
      ? initial.name.trim() !== values.name.trim()
      : initial[field] !== values[field],
  )
}

/** Texte de la confirmation « Quitter sans enregistrer ? ». */
export function programHeaderLeaveDescription(fields: Array<keyof ProgramHeaderValues>): string {
  const labels = fields.map((field) => HEADER_FIELD_LABELS[field])
  const list =
    labels.length > 1 ? `${labels.slice(0, -1).join(', ')} et ${labels.at(-1)}` : labels[0] ?? ''
  return `Vos changements (${list}) ne sont pas enregistrés et seront perdus.`
}

type DuplicableProgram = {
  name: string
  duration_weeks?: number | null
  program_sessions?: Array<{
    week_index: number
    day_of_week: number
    workout_template_id: string
    sort_order?: number | null
    template_snapshot: unknown
    time_local?: string | null
  }> | null
}

/**
 * Copie d'un programme en brouillon sans client : mêmes séances (copies figées comprises),
 * même durée, début aujourd'hui. Le coach choisit ensuite le client et la date.
 */
export function buildProgramDuplicateInput(program: DuplicableProgram, todayIso: string) {
  return {
    name: `${program.name.trim()} (copie)`,
    athleteId: null,
    durationWeeks: program.duration_weeks ?? 1,
    startDate: todayIso,
    status: 'draft' as const,
    sessions: (program.program_sessions ?? []).map(
      (session): ProgramSessionSlotInput => ({
      weekIndex: session.week_index,
      dayOfWeek: session.day_of_week,
      workoutTemplateId: session.workout_template_id,
      sortOrder: session.sort_order ?? 0,
      templateSnapshot: session.template_snapshot as ProgramTemplateSnapshot,
      timeLocal: session.time_local ?? null,
    }),
    ),
  }
}
