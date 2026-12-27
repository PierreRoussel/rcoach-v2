import { scheduledDateForSession } from '../../../src/lib/coach/program-dates.ts'
import {
  expandSessionOccurrences,
  type ScheduledSession,
} from '../../../src/lib/schedule/expand-occurrences.ts'
import {
  applyPlannedLoads,
  buildPlannedLoads,
  plannedLoadsForDate,
  toPlannedSet,
  PLANNED_MAX_SETS,
  type PlannedLine,
  type PlannedSet,
} from '../../../src/lib/schedule/planned-loads.ts'
import { graphqlAsUser } from '../../_exercise/hasura.ts'
import { BoundsError } from '../bounds.ts'
import type { ToolContext } from './registry.ts'
import { parseSet } from './write-template.ts'

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const MAX_RANGE_DAYS = 62
const DAY_MS = 86_400_000

type TemplateRow = {
  id: string
  name: string
  session_mode: string | null
  workout_template_exercises: Array<{
    exercise_id: string | null
    exercise: { id: string; name: string; name_fr: string | null } | null
    workout_template_sets: Array<{
      set_type: string | null
      weight_kg: number | null
      reps: number | null
      duration_seconds: number | null
      rest_seconds: number | null
      target_rpe: number | null
    }>
  }>
}

type ScheduledRow = ScheduledSession & {
  workout_template: TemplateRow | null
  workout_template_b: TemplateRow | null
}

type Snapshot = {
  name?: string
  sessionMode?: string
  adjusted?: boolean
  exercises: Array<{ exerciseId: string; exerciseName?: string; sets: Array<Partial<PlannedSet>> }>
}

type ProgramSessionRow = {
  id: string
  week_index: number
  day_of_week: number
  template_snapshot: unknown
  program: {
    name: string
    coach_id: string | null
    start_date: string | null
    athlete: { display_name: string | null } | null
  } | null
}

const TEMPLATE_FIELDS = `
  id
  name
  session_mode
  workout_template_exercises(order_by: { sort_order: asc }) {
    exercise_id
    exercise { id name name_fr }
    workout_template_sets(order_by: { set_index: asc }) {
      set_type weight_kg reps duration_seconds rest_seconds target_rpe
    }
  }
`

const SCHEDULED_FIELDS = `
  id title workout_template_id workout_template_id_b recurrence_type weekdays
  scheduled_date time_local start_date end_date is_active planned_loads
  workout_template { ${TEMPLATE_FIELDS} }
  workout_template_b { ${TEMPLATE_FIELDS} }
`

const PROGRAM_SESSION_FIELDS = `
  id week_index day_of_week template_snapshot
  program { name coach_id start_date athlete { display_name } }
`

function parseDay(value: unknown, label: string): Date {
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : null
  if (!date || Number.isNaN(date.getTime()) || toDayKey(date) !== value) {
    throw new BoundsError(400, `${label} doit être une date YYYY-MM-DD.`)
  }
  return date
}

function toDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`
}

/** Même filtre que l'app (templateToDraft) : une ligne sans exercice est ignorée. */
function templateLines(template: TemplateRow): PlannedLine[] {
  return template.workout_template_exercises.flatMap((line) => {
    const exerciseId = line.exercise?.id ?? line.exercise_id
    if (!exerciseId) return []
    return [
      {
        exerciseId,
        exerciseName: line.exercise?.name_fr?.trim() || line.exercise?.name || null,
        sets: line.workout_template_sets.map((set) =>
          toPlannedSet({
            setType: set.set_type,
            weightKg: set.weight_kg,
            reps: set.reps,
            durationSeconds: set.duration_seconds,
            restSeconds: set.rest_seconds,
            targetRpe: set.target_rpe,
          }),
        ),
      },
    ]
  })
}

function withPlannedSets(lines: PlannedLine[], planned: ReturnType<typeof plannedLoadsForDate>) {
  const indexed = lines.map((line) => ({
    ...line,
    sets: line.sets.map((set, setIndex) => ({ ...set, setIndex })),
  }))
  return applyPlannedLoads(indexed, planned).map((line) => ({
    exerciseId: line.exerciseId,
    exerciseName: line.exerciseName,
    sets: line.sets.map(toPlannedSet),
  }))
}

function readSnapshot(value: unknown): Snapshot | null {
  const snapshot = value as Snapshot | null
  return snapshot && typeof snapshot === 'object' && Array.isArray(snapshot.exercises) ? snapshot : null
}

function snapshotLines(snapshot: Snapshot): PlannedLine[] {
  return snapshot.exercises.map((line) => ({
    exerciseId: line.exerciseId,
    exerciseName: line.exerciseName ?? null,
    sets: (line.sets ?? []).map(toPlannedSet),
  }))
}

function describeLines(lines: PlannedLine[]) {
  return lines.map((line, position) => ({
    position,
    exercise_id: line.exerciseId,
    name: line.exerciseName ?? null,
    sets: line.sets.map((set) => ({
      set_type: set.setType,
      reps: set.reps,
      weight_kg: set.weightKg,
      duration_seconds: set.durationSeconds,
      rest_seconds: set.restSeconds,
      target_rpe: set.targetRpe,
    })),
  }))
}

function occurrenceTemplate(row: ScheduledRow, templateId: string | null): TemplateRow | null {
  if (!templateId) return null
  return [row.workout_template, row.workout_template_b].find((item) => item?.id === templateId) ?? null
}

/** Séances à venir (planning du compte + programmes coach), avec leurs charges prévues. */
export async function runListPlannedSessions(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const from = parseDay(args.from ?? new Date().toISOString().slice(0, 10), 'from')
  const to = args.to == null ? new Date(from.getTime() + 14 * DAY_MS) : parseDay(args.to, 'to')
  const days = Math.round((to.getTime() - from.getTime()) / DAY_MS)
  if (days < 0) throw new BoundsError(400, 'to doit être après from.')
  if (days > MAX_RANGE_DAYS) throw new BoundsError(400, `Période trop longue (max ${MAX_RANGE_DAYS} jours).`)

  const data = await graphqlAsUser<{
    scheduled_sessions: ScheduledRow[]
    program_sessions: ProgramSessionRow[]
  }>(
    `query AgentPlannedSessions($userId: uuid!) {
      scheduled_sessions(where: { user_id: { _eq: $userId }, is_active: { _eq: true } }) {
        ${SCHEDULED_FIELDS}
      }
      program_sessions(where: { program: {
        start_date: { _is_null: false }
        status: { _eq: "active" }
        _or: [{ coach_id: { _eq: $userId } }, { athlete_id: { _eq: $userId } }]
      } }) {
        ${PROGRAM_SESSION_FIELDS}
      }
    }`,
    ctx.userId,
    { userId: ctx.userId },
  )

  const personal = data.scheduled_sessions.flatMap((row) =>
    expandSessionOccurrences(row, from, to).map((occurrence) => {
      const template = occurrenceTemplate(row, occurrence.workoutTemplateId)
      return {
        source: 'planning',
        scheduled_session_id: row.id,
        date: occurrence.date,
        time_local: occurrence.timeLocal,
        title: occurrence.title,
        adjusted: Boolean(occurrence.plannedLoads),
        editable: Boolean(template) && template?.session_mode !== 'emom',
        exercises: template
          ? describeLines(withPlannedSets(templateLines(template), occurrence.plannedLoads ?? null))
          : [],
      }
    }),
  )

  const fromKey = toDayKey(from)
  const toKey = toDayKey(to)
  const programs = data.program_sessions.flatMap((row) => {
    const date = scheduledDateForSession(row.program?.start_date, row.week_index, row.day_of_week)
    const snapshot = readSnapshot(row.template_snapshot)
    if (!date || !snapshot) return []
    const dateKey = toDayKey(date)
    if (dateKey < fromKey || dateKey > toKey) return []
    return [
      {
        source: 'coach_program',
        program_session_id: row.id,
        date: dateKey,
        title: snapshot.name ?? 'Séance',
        program: row.program?.name ?? null,
        athlete: row.program?.athlete?.display_name ?? null,
        adjusted: snapshot.adjusted === true,
        editable: row.program?.coach_id === ctx.userId && snapshot.sessionMode !== 'emom',
        exercises: describeLines(snapshotLines(snapshot)),
      },
    ]
  })

  return {
    sessions: [...personal, ...programs].sort((a, b) => a.date.localeCompare(b.date)),
  }
}

/** Séries demandées posées sur les lignes actuelles ; un champ absent garde la valeur en place. */
function editLines(current: PlannedLine[], raw: unknown): PlannedLine[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new BoundsError(400, 'Au moins un exercice est requis.')
  }
  const next = [...current]
  const seen = new Set<number>()
  for (const item of raw) {
    const row = (item ?? {}) as { position?: unknown; sets?: unknown }
    const position = row.position
    const line = typeof position === 'number' ? current[position] : undefined
    if (!line || typeof position !== 'number' || seen.has(position)) {
      throw new BoundsError(400, `Position d’exercice invalide : ${String(position)}.`)
    }
    seen.add(position)
    if (!Array.isArray(row.sets) || row.sets.length === 0 || row.sets.length > PLANNED_MAX_SETS) {
      throw new BoundsError(400, `Exercice ${position} : entre 1 et ${PLANNED_MAX_SETS} séries.`)
    }
    // Séries ajoutées : elles prolongent la dernière série de travail.
    const last = line.sets.at(-1) ?? toPlannedSet({})
    next[position] = {
      ...line,
      sets: row.sets.map((set, index) => {
        const input = parseSet(set, `Exercice ${position}, série ${index + 1} :`)
        const base = line.sets[index] ?? last
        return toPlannedSet({
          setType: input.set_type ?? base.setType,
          reps: input.reps ?? base.reps,
          weightKg: input.weight_kg ?? base.weightKg,
          durationSeconds: input.duration_seconds ?? base.durationSeconds,
          restSeconds: input.rest_seconds ?? base.restSeconds,
          targetRpe: input.target_rpe ?? base.targetRpe,
        })
      }),
    }
  }
  return next
}

function assertNotPast(dateKey: string) {
  // Un jour de marge : « aujourd'hui » de l'utilisateur peut être hier en UTC.
  if (dateKey < toDayKey(new Date(Date.now() - DAY_MS))) {
    throw new BoundsError(400, 'Cette séance est déjà passée.')
  }
}

async function setScheduledLoads(ctx: ToolContext, id: string, args: Record<string, unknown>) {
  const day = parseDay(args.date, 'date')
  const date = toDayKey(day)
  const data = await graphqlAsUser<{ scheduled_sessions: ScheduledRow[] }>(
    `query AgentScheduledSession($id: uuid!, $userId: uuid!) {
      scheduled_sessions(where: { id: { _eq: $id }, user_id: { _eq: $userId } }) {
        ${SCHEDULED_FIELDS}
      }
    }`,
    ctx.userId,
    { id, userId: ctx.userId },
  )
  const row = data.scheduled_sessions[0]
  if (!row) throw new BoundsError(404, 'Séance planifiée introuvable.')
  const occurrence = expandSessionOccurrences(row, day, day)[0]
  if (!occurrence) throw new BoundsError(400, `Aucune séance prévue le ${date} pour cette planification.`)
  const template = occurrenceTemplate(row, occurrence.workoutTemplateId)
  if (!template) throw new BoundsError(400, 'Cette séance n’a pas de modèle : aucune charge à fixer.')
  if (template.session_mode === 'emom') {
    throw new BoundsError(400, 'Charges par date indisponibles pour une séance EMOM.')
  }
  assertNotPast(date)

  const base = templateLines(template)
  const lines = args.reset === true
    ? base
    : editLines(withPlannedSets(base, occurrence.plannedLoads ?? null), args.exercises)
  const loads = args.reset === true ? null : buildPlannedLoads(template.id, base, lines)
  const session = {
    scheduled_session_id: id,
    date,
    title: occurrence.title,
    adjusted: loads !== null,
    exercises: describeLines(lines),
  }
  if (args.dry_run !== false) return { preview: session, persisted: false }

  const now = new Date().toISOString()
  const result = loads
    ? await graphqlAsUser<{ update_scheduled_sessions_by_pk: { id: string } | null }>(
        `mutation AgentSetPlannedLoads($id: uuid!, $loads: jsonb!, $now: timestamptz!) {
          update_scheduled_sessions_by_pk(
            pk_columns: { id: $id }
            _append: { planned_loads: $loads }
            _set: { updated_at: $now }
          ) { id }
        }`,
        ctx.userId,
        { id, loads: { [date]: loads }, now },
      )
    : await graphqlAsUser<{ update_scheduled_sessions_by_pk: { id: string } | null }>(
        `mutation AgentClearPlannedLoads($id: uuid!, $date: String!, $now: timestamptz!) {
          update_scheduled_sessions_by_pk(
            pk_columns: { id: $id }
            _delete_key: { planned_loads: $date }
            _set: { updated_at: $now }
          ) { id }
        }`,
        ctx.userId,
        { id, date, now },
      )
  if (!result.update_scheduled_sessions_by_pk) {
    throw new BoundsError(404, 'Séance planifiée introuvable.')
  }
  return { session, persisted: true }
}

async function setProgramSessionLoads(ctx: ToolContext, id: string, args: Record<string, unknown>) {
  if (args.reset === true) {
    throw new BoundsError(400, 'reset ne concerne que le planning (scheduled_session_id).')
  }
  // coach_id explicite : l'athlète voit aussi ces séances, mais seul son coach peut les modifier.
  const data = await graphqlAsUser<{
    program_sessions: ProgramSessionRow[]
    workouts: Array<{ id: string }>
  }>(
    `query AgentProgramSession($id: uuid!, $userId: uuid!) {
      program_sessions(where: { id: { _eq: $id }, program: { coach_id: { _eq: $userId } } }) {
        ${PROGRAM_SESSION_FIELDS}
      }
      workouts(where: { program_session_id: { _eq: $id } }, limit: 1) { id }
    }`,
    ctx.userId,
    { id, userId: ctx.userId },
  )
  const row = data.program_sessions[0]
  const snapshot = readSnapshot(row?.template_snapshot)
  if (!row || !snapshot) throw new BoundsError(404, 'Séance de programme introuvable.')
  if (snapshot.sessionMode === 'emom') {
    throw new BoundsError(400, 'Charges par date indisponibles pour une séance EMOM.')
  }
  if (data.workouts.length > 0) {
    throw new BoundsError(400, 'Séance déjà réalisée : ses charges ne peuvent plus changer.')
  }
  const date = scheduledDateForSession(row.program?.start_date, row.week_index, row.day_of_week)
  if (date) assertNotPast(toDayKey(date))

  const lines = editLines(snapshotLines(snapshot), args.exercises)
  const session = {
    program_session_id: id,
    date: date ? toDayKey(date) : null,
    title: snapshot.name ?? 'Séance',
    program: row.program?.name ?? null,
    athlete: row.program?.athlete?.display_name ?? null,
    adjusted: true,
    exercises: describeLines(lines),
  }
  if (args.dry_run !== false) return { preview: session, persisted: false }

  const result = await graphqlAsUser<{ update_program_sessions_by_pk: { id: string } | null }>(
    `mutation AgentAdjustProgramSession($id: uuid!, $snapshot: jsonb!) {
      update_program_sessions_by_pk(
        pk_columns: { id: $id }
        _set: { template_snapshot: $snapshot }
      ) { id }
    }`,
    ctx.userId,
    {
      id,
      snapshot: {
        ...snapshot,
        adjusted: true,
        exercises: snapshot.exercises.map((line, index) => ({ ...line, sets: lines[index]!.sets })),
      },
    },
  ).catch((error: unknown) => {
    // Séances du client non partagées : seul le verrou en base sait qu'elle est faite.
    if (error instanceof Error && error.message.includes('program_session_done')) {
      throw new BoundsError(400, 'Séance déjà réalisée : ses charges ne peuvent plus changer.')
    }
    throw error
  })
  if (!result.update_program_sessions_by_pk) {
    throw new BoundsError(404, 'Séance de programme introuvable.')
  }
  return { session, persisted: true }
}

/** Fixe séries / répétitions / charges d'une seule date, sans toucher au modèle. */
export async function runSetPlannedLoads(
  ctx: ToolContext,
  args: Record<string, unknown>,
): Promise<unknown> {
  const { scheduled_session_id: scheduledId, program_session_id: programId } = args
  if ((scheduledId == null) === (programId == null)) {
    throw new BoundsError(400, 'Indiquer scheduled_session_id ou program_session_id (un seul).')
  }
  const id = scheduledId ?? programId
  if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
    throw new BoundsError(400, 'Identifiant de séance invalide.')
  }
  return scheduledId != null
    ? setScheduledLoads(ctx, id, args)
    : setProgramSessionLoads(ctx, id, args)
}
