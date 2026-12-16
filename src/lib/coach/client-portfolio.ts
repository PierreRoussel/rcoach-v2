import { subDays } from 'date-fns'

import {
  buildWeeklyAttendance,
  computeAdherence,
  dateKey,
  computeEngagementRisk,
  pickCurrentProgram,
  plannedSessionsFromPrograms,
  workoutVolume,
  type EngagementRisk,
  type InsightProgram,
  type InsightWorkout,
  type RiskLevel,
} from '@/lib/coach/client-insights'

export type PortfolioClient = {
  athleteId: string
  label: string
  email: string | null
  /** Date d'ajout du client (période de grâce). */
  since?: string | null
  /** Profil sportif du coach lui-même (entrée virtuelle, sans suivi client). */
  isSelf?: boolean
}

export type PortfolioRow = PortfolioClient & {
  risk: EngagementRisk
  lastWorkoutAt: string | null
  sessionsLast7Days: number
  volumeLast7Days: number
  adherenceRate: number | null
  dietDaysLast7: number
  /** Séances par semaine, 8 dernières semaines (plus ancienne → plus récente). */
  weeklySessions: number[]
  programName: string | null
}

const RISK_ORDER: Record<RiskLevel, number> = { risk: 0, watch: 1, ok: 2 }

export function buildPortfolioRows(
  clients: PortfolioClient[],
  data: {
    workouts: Array<InsightWorkout & { user_id: string }>
    meal_log_entries: Array<{ user_id: string; logged_date: string }>
    programs: Array<InsightProgram & { athlete_id: string }>
  },
  now = new Date(),
): PortfolioRow[] {
  const weekAgo = subDays(now, 7)
  const weekAgoKey = dateKey(weekAgo)

  return clients
    .map((client) => {
      const workouts = data.workouts.filter((w) => w.user_id === client.athleteId)
      const mealDates = data.meal_log_entries
        .filter((m) => m.user_id === client.athleteId)
        .map((m) => m.logged_date)
      const programs = data.programs.filter((p) => p.athlete_id === client.athleteId)
      const planned = plannedSessionsFromPrograms(programs)
      const recent = workouts.filter((w) => new Date(w.started_at) >= weekAgo)
      const sorted = [...workouts].sort((a, b) => b.started_at.localeCompare(a.started_at))
      return {
        ...client,
        risk: computeEngagementRisk({ workouts, planned, mealDates, clientSince: client.since, now }),
        lastWorkoutAt: sorted[0]?.started_at ?? null,
        sessionsLast7Days: recent.length,
        volumeLast7Days: recent.reduce((sum, w) => sum + workoutVolume(w), 0),
        adherenceRate: computeAdherence(planned, workouts, now, 28).rate,
        dietDaysLast7: new Set(mealDates.filter((d) => d > weekAgoKey)).size,
        weeklySessions: buildWeeklyAttendance(workouts, planned, now, 8).map((w) => w.done),
        programName: pickCurrentProgram(programs, now)?.name ?? null,
      }
    })
    .sort(
      (a, b) =>
        Number(Boolean(b.isSelf)) - Number(Boolean(a.isSelf)) ||
        RISK_ORDER[a.risk.level] - RISK_ORDER[b.risk.level] ||
        b.risk.score - a.risk.score ||
        a.label.localeCompare(b.label),
    )
}

/** Le profil « Moi-même » est exclu des compteurs de suivi client. */
export function summarizePortfolio(allRows: PortfolioRow[]) {
  const rows = allRows.filter((r) => !r.isSelf)
  return {
    total: rows.length,
    risk: rows.filter((r) => r.risk.level === 'risk').length,
    watch: rows.filter((r) => r.risk.level === 'watch').length,
    ok: rows.filter((r) => r.risk.level === 'ok').length,
    sessionsLast7Days: rows.reduce((s, r) => s + r.sessionsLast7Days, 0),
    volumeLast7Days: rows.reduce((s, r) => s + r.volumeLast7Days, 0),
  }
}
