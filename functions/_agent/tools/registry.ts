import type { AgentScope } from '../scopes.ts'
import { TOOL_REQUIRED_SCOPES } from '../scopes.ts'
import { runListRecentWorkouts } from './read-workouts.ts'
import { runGetWorkoutDetails } from './read-workout-details.ts'
import { runGetWeightSeries } from './read-weight.ts'
import { runGetDailyNutrition } from './read-nutrition.ts'
import { runSetCalorieTarget } from './write-calorie.ts'
import { runSetWeightGoalDeadline } from './write-goal.ts'
import { runFindOrCreateExercise } from './write-exercise.ts'
import { runCreateOrUpdateTemplate } from './write-template.ts'
import { runCreateScheduledSession } from './write-schedule.ts'
import { runListPlannedSessions, runSetPlannedLoads } from './planned-loads.ts'

export type ToolContext = {
  userId: string
  scopes: readonly AgentScope[]
}

export type ToolDefinition = {
  name: string
  description: string
  requiredScopes: AgentScope[]
  inputSchema: Record<string, unknown>
  handler: (ctx: ToolContext, args: Record<string, unknown>) => Promise<unknown>
}

export const AGENT_TOOLS: ToolDefinition[] = [
  {
    name: 'list_recent_workouts',
    description:
      'Liste les dernières séances d’entraînement terminées (titre et horaires). Détail via get_workout_details.',
    requiredScopes: TOOL_REQUIRED_SCOPES.list_recent_workouts,
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
      },
    },
    handler: runListRecentWorkouts,
  },
  {
    name: 'get_workout_details',
    description:
      'Détail d’une séance terminée : exercices et séries (charge en kg, répétitions, RPE, type, durée, distance). rpe null = non saisi. Au poids du corps, weight_kg est le lest ajouté. Sans workout_id : la dernière séance.',
    requiredScopes: TOOL_REQUIRED_SCOPES.get_workout_details,
    inputSchema: {
      type: 'object',
      properties: {
        workout_id: {
          type: 'string',
          format: 'uuid',
          description: 'id renvoyé par list_recent_workouts',
        },
      },
    },
    handler: runGetWorkoutDetails,
  },
  {
    name: 'get_weight_series',
    description: 'Retourne la courbe de poids (weight_entries).',
    requiredScopes: TOOL_REQUIRED_SCOPES.get_weight_series,
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 365, default: 90 },
      },
    },
    handler: runGetWeightSeries,
  },
  {
    name: 'get_daily_nutrition',
    description: 'Totaux kcal du jour + objectif quotidien.',
    requiredScopes: TOOL_REQUIRED_SCOPES.get_daily_nutrition,
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD (défaut: aujourd’hui UTC)' },
      },
    },
    handler: runGetDailyNutrition,
  },
  {
    name: 'set_calorie_target',
    description: 'Définit l’objectif kcal quotidien (800–6000).',
    requiredScopes: TOOL_REQUIRED_SCOPES.set_calorie_target,
    inputSchema: {
      type: 'object',
      required: ['daily_calorie_target'],
      properties: {
        daily_calorie_target: { type: 'number' },
      },
    },
    handler: runSetCalorieTarget,
  },
  {
    name: 'set_weight_goal_deadline',
    description: 'Met à jour projected_completion_at de l’objectif poids existant.',
    requiredScopes: TOOL_REQUIRED_SCOPES.set_weight_goal_deadline,
    inputSchema: {
      type: 'object',
      required: ['projected_completion_at'],
      properties: {
        projected_completion_at: { type: 'string', format: 'date-time' },
      },
    },
    handler: runSetWeightGoalDeadline,
  },
  {
    name: 'find_or_create_exercise',
    description:
      'Trouve un exercice similaire ou crée un exercice utilisateur (manual) si aucun match.',
    requiredScopes: TOOL_REQUIRED_SCOPES.find_or_create_exercise,
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string' },
        name_fr: { type: 'string' },
        muscle_group: { type: 'string' },
        equipment: { type: 'string' },
        tracking_mode: { type: 'string' },
        client_request_id: { type: 'string' },
      },
    },
    handler: runFindOrCreateExercise,
  },
  {
    name: 'create_or_update_template',
    description:
      'Crée un modèle d’entraînement (circuit ou EMOM, personnel ou coach). dry_run=true (défaut) renvoie une preview sans persist.',
    requiredScopes: TOOL_REQUIRED_SCOPES.create_or_update_template,
    inputSchema: {
      type: 'object',
      required: ['name', 'exercises'],
      properties: {
        name: { type: 'string', maxLength: 120 },
        dry_run: { type: 'boolean', default: true },
        client_request_id: { type: 'string' },
        scope: { type: 'string', enum: ['personal', 'coach'], default: 'personal' },
        default_rest_seconds: { type: 'integer', minimum: 0, maximum: 900 },
        session_mode: { type: 'string', enum: ['circuit', 'emom'], default: 'circuit' },
        emom_interval_seconds: { type: 'integer', minimum: 10, maximum: 600 },
        emom_total_minutes: { type: 'integer', minimum: 1, maximum: 180 },
        exercises: {
          type: 'array',
          items: {
            type: 'object',
            required: ['exercise_id'],
            properties: {
              exercise_id: { type: 'string' },
              equipment: {
                type: 'string',
                description:
                  'Équipement de la ligne (barbell, dumbbell, cable…). Défaut : celui du catalogue.',
              },
              position: { type: 'integer' },
              superset_id: { type: 'integer', description: 'Même valeur = exercices enchaînés.' },
              emom_group_id: { type: 'integer', description: 'Groupe EMOM (même minute).' },
              tracking_mode: {
                type: 'string',
                enum: ['auto', 'weighted', 'bodyweight', 'timed', 'loaded_timed', 'cardio'],
              },
              notes: { type: 'string', maxLength: 500 },
              default_rest_seconds: { type: 'integer', minimum: 0, maximum: 900 },
              sets: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    set_type: { type: 'string', enum: ['normal', 'warmup', 'failure'] },
                    reps: { type: 'integer' },
                    reps_max: { type: 'integer' },
                    weight_kg: { type: 'number' },
                    rest_seconds: { type: 'integer' },
                    duration_seconds: { type: 'integer' },
                    distance_m: { type: 'integer' },
                    target_rpe: { type: 'number' },
                    target_percent_1rm: { type: 'number' },
                    tempo: { type: 'string', pattern: '^[0-9X]{4}$' },
                    is_amrap: { type: 'boolean' },
                  },
                },
              },
            },
          },
        },
      },
    },
    handler: runCreateOrUpdateTemplate,
  },
  {
    name: 'create_scheduled_session',
    description:
      'Planifie une séance à partir d’un modèle. Pour fixer ses séries, répétitions et charges à cette date, enchaîner avec set_planned_loads. dry_run=true (défaut) renvoie une preview sans persist.',
    requiredScopes: TOOL_REQUIRED_SCOPES.create_scheduled_session,
    inputSchema: {
      type: 'object',
      required: ['title', 'scheduled_date'],
      properties: {
        title: { type: 'string' },
        scheduled_date: { type: 'string' },
        time_local: { type: 'string' },
        workout_template_id: { type: 'string' },
        dry_run: { type: 'boolean', default: true },
        client_request_id: { type: 'string' },
      },
    },
    handler: runCreateScheduledSession,
  },
  {
    name: 'list_planned_sessions',
    description:
      'Séances à venir avec leurs exercices et leurs séries prévues (répétitions, charge en kg) : planning du compte, programmes reçus d’un coach et, pour un coach, programmes de ses clients. adjusted=true : charges fixées pour cette date. editable=false : lecture seule.',
    requiredScopes: TOOL_REQUIRED_SCOPES.list_planned_sessions,
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'YYYY-MM-DD (défaut : aujourd’hui UTC)' },
        to: { type: 'string', description: 'YYYY-MM-DD (défaut : from + 14 jours, 62 jours max)' },
      },
    },
    handler: runListPlannedSessions,
  },
  {
    name: 'set_planned_loads',
    description:
      'Fixe séries, répétitions et charges d’une séance à une seule date (ex. 5×8 à 60 kg le 8 janvier), sans changer le modèle ni les autres dates. Prendre les identifiants dans list_planned_sessions : scheduled_session_id + date pour le planning du compte, ou program_session_id pour une séance d’un programme coach. Les exercices non cités ne changent pas. dry_run=true (défaut) renvoie une preview sans persist.',
    requiredScopes: TOOL_REQUIRED_SCOPES.set_planned_loads,
    inputSchema: {
      type: 'object',
      properties: {
        scheduled_session_id: { type: 'string', format: 'uuid' },
        date: { type: 'string', description: 'YYYY-MM-DD, requis avec scheduled_session_id' },
        program_session_id: { type: 'string', format: 'uuid' },
        exercises: {
          type: 'array',
          items: {
            type: 'object',
            required: ['position', 'sets'],
            properties: {
              position: {
                type: 'integer',
                minimum: 0,
                description: 'Position de l’exercice renvoyée par list_planned_sessions',
              },
              sets: {
                type: 'array',
                minItems: 1,
                maxItems: 20,
                description:
                  'Toutes les séries de l’exercice, dans l’ordre. Un champ absent garde la valeur actuelle.',
                items: {
                  type: 'object',
                  properties: {
                    set_type: { type: 'string', enum: ['normal', 'warmup', 'failure'] },
                    reps: { type: 'integer' },
                    weight_kg: { type: 'number' },
                    rest_seconds: { type: 'integer' },
                    duration_seconds: { type: 'integer' },
                    target_rpe: { type: 'number' },
                  },
                },
              },
            },
          },
        },
        reset: {
          type: 'boolean',
          default: false,
          description: 'Avec scheduled_session_id : revenir aux charges du modèle pour cette date.',
        },
        dry_run: { type: 'boolean', default: true },
        client_request_id: { type: 'string' },
      },
    },
    handler: runSetPlannedLoads,
  },
]

export function listToolDescriptors() {
  return AGENT_TOOLS.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
    requiredScopes: tool.requiredScopes,
  }))
}

export function getTool(name: string): ToolDefinition | undefined {
  return AGENT_TOOLS.find((tool) => tool.name === name)
}

export function buildOpenApiDocument(baseUrl: string) {
  const paths: Record<string, unknown> = {
    '/v1/tools/call': {
      post: {
        operationId: 'callAgentTool',
        summary: 'Appelle un tool RCoach agent',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['tool', 'arguments'],
                properties: {
                  tool: { type: 'string', enum: AGENT_TOOLS.map((t) => t.name) },
                  arguments: { type: 'object' },
                  client_request_id: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'OK' },
          '401': { description: 'Unauthorized' },
          '403': { description: 'Forbidden scope' },
          '429': { description: 'Rate limited' },
        },
      },
    },
  }

  for (const tool of AGENT_TOOLS) {
    paths[`/v1/tools/${tool.name}`] = {
      post: {
        operationId: tool.name,
        summary: tool.description,
        security: [{ bearerAuth: [] }],
        requestBody: {
          content: {
            'application/json': { schema: tool.inputSchema },
          },
        },
        responses: { '200': { description: 'OK' } },
      },
    }
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'RCoach Agent API',
      version: '1.0.0',
      description: 'Gateway tools pour agents IA (Claude / ChatGPT / Gemini).',
    },
    servers: [{ url: baseUrl }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'PAT rca_*' },
      },
    },
    paths,
  }
}
