import type { Page, Route } from '@playwright/test'

import { NHOST_GRAPHQL_URL } from './stable'

export const LEA_ID = '00000000-0000-4000-8000-0000000c0a01'
export const LEA_WORKOUT_ID = '00000000-0000-4000-8000-0000000c0b01'

/** Sujet du JWT : la liste ne garde que les relations du coach connecté. */
export function coachIdFromRoute(route: Route): string {
  const token = (route.request().headers().authorization ?? '').replace(/^Bearer /, '')
  const payload = Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')
  return (JSON.parse(payload || '{}') as { sub?: string }).sub ?? ''
}

function daysAgo(days: number, hour = 18) {
  const date = new Date()
  date.setDate(date.getDate() - days)
  date.setHours(hour, 0, 0, 0)
  return date
}

/**
 * Portefeuille simulé, sans écriture : Léa Martin suit un programme commencé il y a 7 jours.
 * Séance d'il y a 5 jours faite (notification non lue), séance d'hier ratée.
 */
export async function mockCoachPortfolio(page: Page) {
  const state = { readIds: [] as string[], readAll: false }
  // Le programme démarre il y a 7 jours ; les jours se comptent depuis le lundi de cette semaine-là.
  const start = daysAgo(7)
  const startWeekday = (start.getDay() + 6) % 7
  const session = (id: string, daysBefore: number, name: string) => ({
    id,
    week_index: 0,
    day_of_week: startWeekday + 7 - daysBefore,
    template_snapshot: { version: 1, templateId: 'tpl-e2e', name, exercises: [] },
    time_local: null,
  })
  const event = {
    id: '00000000-0000-4000-8000-0000000c0e01',
    athlete_id: LEA_ID,
    kind: 'workout_completed',
    workout_id: LEA_WORKOUT_ID,
    created_at: daysAgo(5, 19).toISOString(),
    read_at: null,
  }
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as {
      query?: string
      variables?: { where?: { id?: { _in?: string[] } } }
    } | null
    const query = body?.query ?? ''
    const reply = (data: unknown) => route.fulfill({ json: { data } })
    if (query.includes('query ListMyCoachClients')) {
      return reply({
        coach_clients: [
          {
            id: '00000000-0000-4000-8000-0000000c0c01',
            coach_id: coachIdFromRoute(route),
            athlete_id: LEA_ID,
            invited_email: 'lea.martin@exemple.fr',
            status: 'active',
            created_at: daysAgo(60).toISOString(),
            archived_at: null,
            last_invited_at: null,
            invite_count: 1,
            first_name: 'Léa',
            last_name: 'Martin',
            birth_date: null,
            phone: null,
            contact_email: null,
            invite_code: null,
            claimed_email: null,
            claimed_at: null,
            share_body_metrics: false,
            share_nutrition: false,
            sharing_requested_at: null,
            athlete: { id: LEA_ID, display_name: 'Léa Martin' },
          },
        ],
      })
    }
    if (query.includes('query GetCoachPortfolio')) {
      return reply({
        workouts: [
          {
            id: LEA_WORKOUT_ID,
            user_id: LEA_ID,
            title: 'Haut du corps E2E',
            started_at: daysAgo(5).toISOString(),
            ended_at: daysAgo(5, 19).toISOString(),
            program_session_id: 's-done',
            workout_exercises: [],
          },
        ],
        meal_log_entries: [],
        programs: [
          {
            id: '00000000-0000-4000-8000-0000000c0d01',
            name: 'Force E2E',
            athlete_id: LEA_ID,
            // Date locale, comme la colonne `date`.
            start_date: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`,
            duration_weeks: 2,
            status: 'active',
            is_template: false,
            program_sessions: [session('s-done', 5, 'Haut du corps E2E'), session('s-missed', 1, 'Jambes E2E')],
          },
        ],
      })
    }
    if (query.includes('query ListMyCoachEvents')) {
      return reply({ coach_events: state.readAll || state.readIds.includes(event.id) ? [] : [{ ...event, coach_id: coachIdFromRoute(route) }] })
    }
    if (query.includes('query ListCoachRelationEvents')) return reply({ coach_events: [] })
    if (query.includes('query ListCoachPosts')) return reply({ coach_posts: [] })
    if (query.includes('mutation MarkCoachEventsRead')) {
      const ids = body?.variables?.where?.id?._in
      if (ids) state.readIds.push(...ids)
      else state.readAll = true
      return reply({ update_coach_events: { affected_rows: 1 } })
    }
    return route.fallback()
  })
  return state
}
