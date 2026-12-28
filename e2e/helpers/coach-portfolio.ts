import type { Page } from '@playwright/test'

import { buildE2eProgram, buildE2eSnapshot } from '../../scripts/lib/e2e-coach-seed.mjs'
import { userIdFromAuthorization } from './auth'
import type { CapturedMutation } from './graphql-guard'
import { NHOST_GRAPHQL_URL } from './stable'

/**
 * Portefeuille coach simulé : un client actif, son programme en cours et un modèle de
 * séance, semblables au seed `scripts/seed-e2e-coach.mjs`. Le compte de test n'a ni
 * client ni programme, et ses données vivent en production : ici rien n'est lu ni écrit
 * côté coach. Les écritures (invitations, identité, facturation, modèles) modifient l'état en mémoire,
 * pour que l'interface relise ce qu'elle vient d'enregistrer.
 */
export const PORTFOLIO_CLIENT = {
  relationId: '00000000-0000-4000-8000-0000000c1e00',
  athleteId: '00000000-0000-4000-8000-0000000a7e00',
  name: 'Athlète E2E',
  email: 'athlete.e2e@example.com',
} as const
export const PORTFOLIO_PROGRAM_ID = '00000000-0000-4000-8000-000000960000'
const TEMPLATE_ID = '00000000-0000-4000-8000-0000007e0000'
const EXERCISE = {
  id: '00000000-0000-4000-8000-0000000e0000',
  name: 'Développé couché E2E',
  name_fr: 'Développé couché E2E',
  muscle_group: 'chest',
  secondary_muscle_groups: [],
  equipment: 'barbell',
  tracking_mode: 'auto',
}
const DAY_MS = 86_400_000

type Row = Record<string, unknown> & { id: string }
type GraphqlData = Record<string, unknown>

export type CoachPortfolioOptions = {
  /** Champs de la relation coach ↔ athlète à remplacer (partage des données…). */
  client?: Record<string, unknown>
  /** Exercices du modèle « E2E — Séance du jour ». */
  templateExercises?: string[]
  /** Réponse à une mutation que le portefeuille ne gère pas (sinon `{}`). */
  respond?: (mutation: CapturedMutation) => GraphqlData | undefined
}

function templateRow(id: string, name: string, now: string): Row {
  return {
    id,
    name,
    folder_name: null,
    created_at: now,
    updated_at: now,
    default_rest_seconds: 60,
    share_token: null,
    session_mode: 'classic',
    emom_interval_seconds: null,
    emom_total_minutes: null,
    workout_template_exercises: [],
  }
}

function seedTemplate(now: string, exercises: string[]): Row {
  return {
    ...templateRow(TEMPLATE_ID, 'E2E — Séance du jour', now),
    workout_template_exercises: exercises.map((name, position) => {
      const exercise = { ...EXERCISE, id: `00000000-0000-4000-8000-0000000e000${position}`, name, name_fr: name }
      return {
        id: `00000000-0000-4000-8000-0000007e010${position}`,
        sort_order: position,
        exercise_id: exercise.id,
        superset_id: null,
        default_rest_seconds: 60,
        target_reps: 10,
        target_weight_kg: 20,
        emom_group_id: null,
        equipment: null,
        tracking_mode: null,
        notes: null,
        exercise,
        workout_template_sets: [0, 1].map((index) => ({
          set_index: index,
          weight_kg: 20,
          reps: 10,
          rest_seconds: 60,
          set_type: 'normal',
          duration_seconds: null,
          target_rpe: null,
          reps_max: null,
          tempo: null,
          target_percent_1rm: null,
          is_amrap: false,
          distance_m: null,
        })),
      }
    }),
  }
}

/**
 * Installe le portefeuille (à appeler avant la connexion). Renvoie les mutations reçues,
 * toutes interceptées.
 */
export async function mockCoachPortfolio(
  page: Page,
  { client = {}, templateExercises = [EXERCISE.name], respond = () => undefined }: CoachPortfolioOptions = {},
): Promise<CapturedMutation[]> {
  const today = new Date()
  const now = today.toISOString()
  const athlete = { id: PORTFOLIO_CLIENT.athleteId, display_name: PORTFOLIO_CLIENT.name }

  const { program_sessions: sessions, ...programColumns } = buildE2eProgram({
    coachId: null,
    athleteId: athlete.id,
    today,
    snapshot: buildE2eSnapshot({ templateId: TEMPLATE_ID, exercise: EXERCISE, capturedAt: now }),
  })
  const program = {
    ...programColumns,
    id: PORTFOLIO_PROGRAM_ID,
    created_at: now,
    athlete,
    program_days: [],
    program_sessions: sessions.data.map((session: Record<string, unknown>, index: number) => ({
      ...session,
      id: `00000000-0000-4000-8000-00000095${String(index).padStart(4, '0')}`,
      time_local: null,
      workout_template: { id: TEMPLATE_ID, name: 'E2E — Séance du jour' },
    })),
  }
  const workout = {
    id: '00000000-0000-4000-8000-0000003e0000',
    user_id: athlete.id,
    user: athlete,
    title: 'Séance libre E2E',
    started_at: new Date(today.getTime() - 2 * DAY_MS).toISOString(),
    ended_at: new Date(today.getTime() - 2 * DAY_MS + 3_600_000).toISOString(),
    program_session_id: null,
    coach_program_id: null,
    coach_prescription_id: null,
    coach_prescription: null,
    heart_rate: null,
    workout_exercises: [
      {
        equipment: null,
        tracking_mode: null,
        exercise: { ...EXERCISE, is_public: true, forked_from: null },
        sets: [{ weight_kg: 60, reps: 10, set_type: 'normal', rpe: 8 }],
      },
    ],
  }

  const relation: Row = {
    id: PORTFOLIO_CLIENT.relationId,
    athlete_id: athlete.id,
    invited_email: PORTFOLIO_CLIENT.email,
    status: 'active',
    created_at: new Date(today.getTime() - 60 * DAY_MS).toISOString(),
    archived_at: null,
    last_invited_at: null,
    invite_count: 1,
    first_name: null,
    last_name: null,
    birth_date: null,
    phone: null,
    contact_email: PORTFOLIO_CLIENT.email,
    invite_code: null,
    claimed_email: null,
    claimed_at: null,
    share_body_metrics: false,
    share_nutrition: false,
    sharing_requested_at: null,
    athlete,
    ...client,
  }
  let relations: Row[] = [relation]
  let charges: Row[] = []
  let templates: Row[] = [seedTemplate(now, templateExercises)]
  let sequence = 0
  const newId = () => `00000000-0000-4000-8000-${String(900_000 + ++sequence).padStart(12, '0')}`

  const updateRelation = (id: unknown, changes: Record<string, unknown>): Row | null => {
    relations = relations.map((row) => (row.id === id ? { ...row, ...changes } : row))
    return relations.find((row) => row.id === id) ?? null
  }

  const read = (name: string, variables: Record<string, unknown>, coachId: string | null): GraphqlData | undefined => {
    switch (name) {
      case 'ListMyCoachClients':
        return { coach_clients: relations.map((row) => ({ ...row, coach_id: coachId })) }
      case 'ListCoachClientCharges':
        return { coach_client_charges: charges }
      case 'GetCoachClientInsights':
        return {
          profiles_by_pk: variables.athleteId === athlete.id ? athlete : null,
          workouts: [workout],
          meal_log_entries: [],
          user_measurements_by_pk: null,
          nutrition_settings_by_pk: null,
          weight_entries: [],
          programs: [program],
        }
      case 'GetCoachPortfolio':
        return { workouts: [workout], meal_log_entries: [], programs: [program] }
      case 'ListClientWorkouts':
      case 'ListClientsLastWorkout':
        return { workouts: [workout] }
      case 'ListCoachProgramProgress':
      case 'ListProgramWorkouts':
        return { workouts: [] }
      case 'ListMyPrograms':
        return { programs: [{ ...program, coach_id: coachId }] }
      case 'GetProgram':
        return { programs_by_pk: variables.id === program.id ? program : null }
      case 'ListMyWorkoutTemplates':
        return { workout_templates: variables.scope === 'coach' ? templates : [] }
      case 'GetWorkoutTemplate':
        return { workout_templates_by_pk: templates.find((template) => template.id === variables.id) ?? null }
      default:
        return undefined
    }
  }

  const write = ({ name, variables }: CapturedMutation, coachId: string | null): GraphqlData | undefined => {
    const object = variables.object as Record<string, unknown>
    const set = variables.set as Record<string, unknown>
    switch (name) {
      case 'UpdateCoachClientIdentity':
        return { update_coach_clients_by_pk: updateRelation(variables.id, set) }
      case 'UpdateCoachClientStatus':
        return { update_coach_clients_by_pk: updateRelation(variables.id, { status: variables.status }) }
      case 'InsertCoachClient': {
        const invitation: Row = {
          ...relation,
          athlete_id: null,
          contact_email: null,
          created_at: now,
          last_invited_at: now,
          invite_code: 'E2E0ABCDEF',
          athlete: null,
          ...object,
          id: newId(),
        }
        relations = [invitation, ...relations]
        return { insert_coach_clients_one: { ...invitation, coach_id: coachId } }
      }
      case 'DeleteCoachClient':
        relations = relations.filter((row) => row.id !== variables.id)
        return { delete_coach_clients_by_pk: { id: variables.id } }
      case 'InsertCoachClientCharge': {
        const charge: Row = {
          currency: 'EUR',
          notes: null,
          ...object,
          id: newId(),
          coach_id: coachId,
          created_at: now,
          updated_at: now,
        }
        charges = [...charges, charge]
        return { insert_coach_client_charges_one: charge }
      }
      case 'UpdateCoachClientCharge':
        charges = charges.map((charge) => (charge.id === variables.id ? { ...charge, ...set } : charge))
        return { update_coach_client_charges_by_pk: charges.find((charge) => charge.id === variables.id) ?? null }
      case 'DeleteCoachClientCharge':
        charges = charges.filter((charge) => charge.id !== variables.id)
        return { delete_coach_client_charges_by_pk: { id: variables.id } }
      case 'InsertWorkoutTemplate': {
        const template = { ...templateRow(newId(), '', now), ...object }
        templates = [template, ...templates]
        return { insert_workout_templates_one: template }
      }
      case 'SetWorkoutTemplateScope':
        return { update_workout_templates_by_pk: { id: variables.id, scope: variables.scope } }
      case 'DeleteWorkoutTemplate':
        templates = templates.filter((template) => template.id !== variables.id)
        return { delete_workout_templates_by_pk: { id: variables.id } }
      default:
        return undefined
    }
  }

  const captured: CapturedMutation[] = []
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') {
      await route.fallback()
      return
    }
    const payload = (request.postDataJSON() as { query?: string; variables?: Record<string, unknown> } | null) ?? {}
    const [, kind, name = ''] = payload.query?.match(/^\s*(query|mutation)\s+(\w+)/) ?? []
    const variables = payload.variables ?? {}
    const coachId = userIdFromAuthorization(request.headers().authorization)

    if (kind === 'mutation') {
      const mutation = { name, variables }
      captured.push(mutation)
      await route.fulfill({ json: { data: respond(mutation) ?? write(mutation, coachId) ?? {} } })
      return
    }
    const data = read(name, variables, coachId)
    if (data) await route.fulfill({ json: { data } })
    else await route.fallback()
  })
  return captured
}
