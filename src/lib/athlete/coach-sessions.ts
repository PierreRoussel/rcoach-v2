import { format } from 'date-fns'

import {
  scheduledDateForSession,
  sessionTitle,
} from '@/lib/coach/program-builder'
import type { Program, ProgramSession } from '@/lib/graphql/operations'
import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'

/** Fenêtre par défaut de la liste athlète (en jours après aujourd'hui). */
export const COACH_SESSIONS_WINDOW_DAYS = 7
/** Retard max affiché : au-delà, la séance ne reste que dans le calendrier. */
export const COACH_SESSIONS_OVERDUE_MAX_DAYS = 7

export type CoachSessionStatus = 'upcoming' | 'today' | 'overdue' | 'done'

export type CoachSessionItem = {
  program: Program
  session: ProgramSession
  title: string
  /** « Prise de masse · S3 » */
  subtitle: string
  date: Date | null
  dueLabel: string
  status: CoachSessionStatus
}

export type CoachSessionGroup = {
  coachId: string
  coachName: string
  coachAvatarUrl: string | null
  /** Séances à afficher par défaut (retard + aujourd'hui + fenêtre), non faites. */
  visible: CoachSessionItem[]
  /** Toutes les séances des programmes actifs, faites comprises. */
  all: CoachSessionItem[]
  /** Programmes terminés (fin de relation) : lecture seule, repliés. */
  finishedPrograms: Program[]
}

const DAY_MS = 86_400_000

function startOfDay(date: Date): Date {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

/** Écart en jours calendaires (positif = futur). */
export function dayDiff(date: Date, today: Date): number {
  return Math.round(
    (startOfDay(date).getTime() - startOfDay(today).getTime()) / DAY_MS,
  )
}

/** « Aujourd'hui », « Demain », « Dans 2 jours », « Mar. 23 déc. », « En retard (2 j) ». */
export function relativeDueLabel(
  date: Date | null,
  today: Date,
  done = false,
): string {
  if (!date) {
    return 'Sans date'
  }
  const diff = dayDiff(date, today)
  if (!done && diff < 0) {
    return `En retard (${-diff} j)`
  }
  if (diff === 0) return 'Aujourd’hui'
  if (diff === 1) return 'Demain'
  if (diff > 1 && diff <= 6) return `Dans ${diff} jours`
  const label = date.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function sessionStatus(
  date: Date | null,
  today: Date,
  done: boolean,
): CoachSessionStatus {
  if (done) return 'done'
  if (!date) return 'upcoming'
  const diff = dayDiff(date, today)
  if (diff === 0) return 'today'
  return diff < 0 ? 'overdue' : 'upcoming'
}

function isFinished(program: Program): boolean {
  return program.status === 'completed'
}

function buildItems(
  program: Program,
  doneSessionIds: ReadonlySet<string>,
  today: Date,
): CoachSessionItem[] {
  return (program.program_sessions ?? []).map((session) => {
    const date = scheduledDateForSession(
      program.start_date,
      session.week_index,
      session.day_of_week,
    )
    const done = doneSessionIds.has(session.id)
    return {
      program,
      session,
      title: sessionTitle(session, session.workout_template?.name),
      subtitle: `${program.name} · S${session.week_index + 1}`,
      date,
      dueLabel: relativeDueLabel(date, today, done),
      status: sessionStatus(date, today, done),
    }
  })
}

function compareItems(a: CoachSessionItem, b: CoachSessionItem): number {
  const ta = a.date?.getTime() ?? Number.POSITIVE_INFINITY
  const tb = b.date?.getTime() ?? Number.POSITIVE_INFINITY
  if (ta !== tb) return ta - tb
  return (a.session.sort_order ?? 0) - (b.session.sort_order ?? 0)
}

/**
 * Regroupe les séances prescrites par coach, triées par date.
 * Groupes triés par prochaine séance à faire (les coachs sans séance à venir en dernier).
 */
export function buildCoachSessionGroups(
  programs: Program[],
  doneSessionIds: ReadonlySet<string>,
  today: Date,
  windowDays = COACH_SESSIONS_WINDOW_DAYS,
): CoachSessionGroup[] {
  const groups = new Map<string, CoachSessionGroup>()

  for (const program of programs) {
    if (program.is_template) continue
    const coachId = program.coach_id ?? program.coach?.id ?? 'unknown'
    let group = groups.get(coachId)
    if (!group) {
      group = {
        coachId,
        coachName: program.coach?.display_name?.trim() || 'Mon coach',
        coachAvatarUrl: program.coach?.avatar_url ?? null,
        visible: [],
        all: [],
        finishedPrograms: [],
      }
      groups.set(coachId, group)
    }

    if (isFinished(program)) {
      group.finishedPrograms.push(program)
      continue
    }

    group.all.push(...buildItems(program, doneSessionIds, today))
  }

  const result = [...groups.values()].map((group) => {
    const all = [...group.all].sort(compareItems)
    const visible = all.filter((item) => {
      if (item.status === 'done') return false
      if (!item.date) return true
      const diff = dayDiff(item.date, today)
      return diff >= -COACH_SESSIONS_OVERDUE_MAX_DAYS && diff <= windowDays
    })
    return { ...group, all, visible }
  })

  const nextTime = (group: CoachSessionGroup) =>
    group.visible[0]?.date?.getTime() ?? Number.POSITIVE_INFINITY

  return result.sort((a, b) => nextTime(a) - nextTime(b))
}

type PrescribedSetLike = {
  weightKg: number | null
  reps: number | null
  durationSeconds: number | null
  targetRpe: number | null
}

/** « 80 kg × 8 · RPE 8 », « 45 s », « 10 reps ». */
export function formatPrescribedSet(set: PrescribedSetLike): string {
  const parts: string[] = []
  if (set.durationSeconds != null && set.reps == null) {
    parts.push(`${set.durationSeconds} s`)
  } else if (set.weightKg != null && set.reps != null) {
    parts.push(`${set.weightKg} kg × ${set.reps}`)
  } else if (set.reps != null) {
    parts.push(`${set.reps} reps`)
  } else if (set.weightKg != null) {
    parts.push(`${set.weightKg} kg`)
  }
  if (set.targetRpe != null) {
    parts.push(`RPE ${set.targetRpe}`)
  }
  return parts.join(' · ') || '—'
}

/** Séances coach au format du calendrier Planning (programmes actifs et terminés). */
export function coachProgramOccurrences(programs: Program[]): ScheduleOccurrence[] {
  return programs.flatMap((program) => {
    if (program.is_template) return []
    const coachName = program.coach?.display_name?.trim() || 'Mon coach'
    return (program.program_sessions ?? []).flatMap((session) => {
      const date = scheduledDateForSession(program.start_date, session.week_index, session.day_of_week)
      if (!date) return []
      return [
        {
          date: format(date, 'yyyy-MM-dd'),
          sessionId: `coach-${session.id}`,
          title: sessionTitle(session, session.workout_template?.name),
          workoutTemplateId: null,
          workoutTemplateName: `Coach ${coachName} · ${program.name}`,
          timeLocal: session.time_local ?? null,
          coach: { program, session, coachName },
        },
      ]
    })
  })
}
