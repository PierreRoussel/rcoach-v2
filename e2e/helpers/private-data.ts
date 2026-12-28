import type { Page } from '@playwright/test'

import { NHOST_GRAPHQL_URL } from './stable'
import { blockGraphqlMutations, type CapturedMutation } from './graphql-guard'

const TEMPLATE_ID = '11111111-1111-4111-8111-111111111111'
const EXERCISE_ID = '33333333-3333-4333-8333-333333333331'
export const SAVED_WORKOUT_ID = '44444444-4444-4444-8444-444444444444'

/** Clé locale `AAAA-MM-JJ`, `offset` jours après aujourd'hui (fuseau du test = celui du navigateur). */
export function dayKey(offset = 0): string {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

const TEMPLATE = {
  id: TEMPLATE_ID,
  name: 'Bas du corps',
  folder_name: null,
  created_at: '2026-09-01T10:00:00Z',
  updated_at: '2026-09-01T10:00:00Z',
  default_rest_seconds: 90,
  share_token: null,
  session_mode: 'circuit',
  emom_interval_seconds: null,
  emom_total_minutes: null,
  workout_template_exercises: [
    {
      id: '22222222-2222-4222-8222-222222222221',
      sort_order: 0,
      exercise_id: EXERCISE_ID,
      superset_id: null,
      default_rest_seconds: 90,
      target_reps: null,
      target_weight_kg: null,
      emom_group_id: null,
      equipment: 'barbell',
      tracking_mode: 'weighted',
      notes: null,
      exercise: {
        id: EXERCISE_ID, name: 'Back Squat', name_fr: 'Squat', muscle_group: 'quadriceps',
        secondary_muscle_groups: [], equipment: 'barbell', tracking_mode: 'weighted',
      },
      workout_template_sets: [0, 1, 2].map((set_index) => ({
        set_index, weight_kg: 60, reps: 8, rest_seconds: 90, set_type: 'normal', duration_seconds: null,
        target_rpe: null, reps_max: null, tempo: null, target_percent_1rm: null, is_amrap: false, distance_m: null,
      })),
    },
  ],
}

const scheduledToday = () => ({
  id: '66666666-6666-4666-8666-666666666666',
  title: 'Bas du corps',
  workout_template_id: TEMPLATE_ID,
  workout_template_id_b: null,
  recurrence_type: 'once',
  weekdays: [],
  scheduled_date: dayKey(),
  time_local: null,
  start_date: dayKey(),
  end_date: null,
  is_active: true,
  planned_loads: null,
  created_at: '2026-09-01T10:00:00Z',
  updated_at: '2026-09-01T10:00:00Z',
  workout_template: { id: TEMPLATE_ID, name: 'Bas du corps' },
  workout_template_b: null,
})

/**
 * Accueil prévisible : une séance « Bas du corps » (squat 3 × 8 à 60 kg) aujourd'hui, une
 * personne de 32 ans. Les autres lectures restent réelles ; aucune mutation n'atteint le serveur.
 */
export async function mockAthleteDay(page: Page): Promise<CapturedMutation[]> {
  const mutations = await blockGraphqlMutations(page, ({ name }) => {
    if (name === 'InsertWorkout') return { insert_workouts_one: { id: SAVED_WORKOUT_ID } }
    if (name === 'DeleteMyWorkoutAdjustments') return { delete_workout_adjustments: { affected_rows: 1 } }
    return undefined
  })
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    const name = /^\s*query\s+(\w+)/.exec(query)?.[1] ?? ''
    const fulfill = (data: unknown) => route.fulfill({ json: { data } })
    if (name === 'GetWorkoutTemplate') return fulfill({ workout_templates_by_pk: TEMPLATE })
    if (/ScheduledSessions$/.test(name)) return fulfill({ scheduled_sessions: [scheduledToday()] })
    if (name === 'ListAssignedCoachPrograms') return fulfill({ programs: [] })
    if (name === 'ListMyWorkoutStreakDates') {
      return fulfill({ workouts: [-2, -4, -6].map((offset) => ({ id: `s${offset}`, started_at: `${dayKey(offset)}T10:00:00Z` })) })
    }
    if (name === 'GetUserMeasurements') {
      const userId = (route.request().postDataJSON() as { variables?: { userId?: string } }).variables?.userId
      return fulfill({
        user_measurements_by_pk: {
          user_id: userId, sex: 'female', age: 32, height_cm: 168, waist_cm: null, neck_cm: null, hip_cm: null,
          activity_level: null, updated_at: '2026-09-01T10:00:00Z',
        },
      })
    }
    return route.fallback()
  })
  return mutations
}

/** Lit la base privée du navigateur, telle qu'écrite par l'app (`null` : aucune base). */
export async function readPrivateRecords(page: Page): Promise<Array<{ userId: string; data: Record<string, unknown> }>> {
  return page.evaluate(async () => {
    if (!(await indexedDB.databases()).some((db) => db.name === 'rcoach-private')) return []
    return new Promise<Array<{ userId: string; data: Record<string, unknown> }>>((resolve, reject) => {
      const open = indexedDB.open('rcoach-private')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const all = open.result.transaction('records').objectStore('records').getAll()
        all.onsuccess = () => {
          open.result.close()
          resolve(all.result)
        }
      }
    })
  })
}

/** Remplace le contenu de la base privée (la page doit avoir déjà ouvert l'app). */
export async function writePrivateRecord(page: Page, data: Record<string, unknown>, userId?: string) {
  await page.evaluate(
    async ({ data, userId }) => {
      const owner = userId ?? (JSON.parse(localStorage.getItem('nhostSession')!) as { user: { id: string } }).user.id
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('rcoach-private')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('records', 'readwrite')
          tx.objectStore('records').clear()
          tx.objectStore('records').put({ userId: owner, version: 1, data })
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      })
    },
    { data, userId },
  )
}
