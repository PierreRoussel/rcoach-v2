import {
  readBearerToken,
  readJsonBody,
  readUserIdFromAccessToken,
} from '../_billing/auth.ts'
import { consumePersistentRateLimit } from '../_agent/rate-limit.ts'
import { handleFunctionCorsPreflight, applyFunctionCors } from '../_shared/cors.ts'
import { graphqlAdminRequest, graphqlUserRequest } from '../_exercise/hasura.ts'
import { photoMonthlyBudgetMicroUsd } from '../_meal-photo/cost.ts'
import { readPhotoMonthSummary } from '../_meal-photo/usage.ts'
import { startOfUtcMonth } from '../_session-import/request.ts'
import { CLIENT_ERROR_RETENTION_DAYS } from '../../src/lib/monitoring/client-error.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
  set?: (header: string, value: string) => FunctionResponse
  setHeader?: (header: string, value: string) => FunctionResponse
  send?: (body?: string) => void
  end?: () => void
}

type AdminKpiAction =
  | {
      action: 'metrics'
      from: string
      to: string
      cohortWeeks: number
    }
  | {
      action: 'recent_lists'
      limit?: number
    }
  | {
      action: 'support_requests'
      limit?: number
    }
  | { action: 'meal_photo_usage' }
  | { action: 'app_funnel'; from: string; to: string }
  | { action: 'client_errors' }

class AdminKpiError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message)
    this.name = 'AdminKpiError'
  }
}

async function assertProfileIsAdmin(accessToken: string): Promise<void> {
  const userId = await readUserIdFromAccessToken(accessToken)
  if (!userId) {
    throw new AdminKpiError(401, 'Session invalide.')
  }

  // Par compte. Une page du tableau de bord envoie quelques requêtes à la fois.
  const rate = await consumePersistentRateLimit(`admin-kpi:${userId}`, {
    limit: 120,
    windowMs: 60_000,
  })
  if (!rate.ok) {
    throw new AdminKpiError(429, 'Trop de demandes, réessayez dans une minute.')
  }

  const data = await graphqlUserRequest<{
    profiles_by_pk: { role: string } | null
  }>(
    `query AdminKpiProfile($id: uuid!) {
      profiles_by_pk(id: $id) {
        role
      }
    }`,
    accessToken,
    { id: userId },
  )

  if (data.profiles_by_pk?.role !== 'admin') {
    throw new AdminKpiError(403, 'Accès admin requis (profiles.role = admin).')
  }
}

function parseAction(body: unknown): AdminKpiAction {
  const payload = readJsonBody<Record<string, unknown>>(body)
  if (!payload || typeof payload.action !== 'string') {
    throw new AdminKpiError(400, 'Corps de requête invalide.')
  }

  switch (payload.action) {
    case 'metrics': {
      const from = typeof payload.from === 'string' ? payload.from : null
      const to = typeof payload.to === 'string' ? payload.to : null
      const cohortWeeks =
        typeof payload.cohortWeeks === 'number' ? payload.cohortWeeks : null

      if (!from || !to || cohortWeeks == null) {
        throw new AdminKpiError(400, 'Paramètres metrics manquants.')
      }

      return { action: 'metrics', from, to, cohortWeeks }
    }
    case 'recent_lists':
      return {
        action: 'recent_lists',
        limit: typeof payload.limit === 'number' ? payload.limit : 25,
      }
    case 'support_requests':
      return {
        action: 'support_requests',
        limit: typeof payload.limit === 'number' ? payload.limit : 50,
      }
    case 'meal_photo_usage':
      return { action: 'meal_photo_usage' }
    case 'app_funnel':
      if (typeof payload.from !== 'string' || typeof payload.to !== 'string') {
        throw new AdminKpiError(400, 'Période manquante.')
      }
      return { action: 'app_funnel', from: payload.from, to: payload.to }
    case 'client_errors':
      return { action: 'client_errors' }
    default:
      throw new AdminKpiError(400, 'Action admin inconnue.')
  }
}

async function handleAction(action: AdminKpiAction): Promise<unknown> {
  switch (action.action) {
    case 'metrics': {
      const data = await graphqlAdminRequest<{
        admin_platform_metrics: { value: unknown }
      }>(
        `query AdminPlatformMetrics($from: date!, $to: date!, $cohortWeeks: Int!) {
          admin_platform_metrics(
            args: { p_from: $from, p_to: $to, p_cohort_weeks: $cohortWeeks }
          ) {
            value
          }
        }`,
        {
          from: action.from,
          to: action.to,
          cohortWeeks: action.cohortWeeks,
        },
      )

      return data.admin_platform_metrics.value
    }
    case 'recent_lists': {
      const data = await graphqlAdminRequest<{
        admin_platform_recent_lists: { value: unknown }
      }>(
        `query AdminPlatformRecentLists($limit: Int!) {
          admin_platform_recent_lists(args: { p_limit: $limit }) {
            value
          }
        }`,
        { limit: action.limit ?? 25 },
      )

      return data.admin_platform_recent_lists.value
    }
    case 'support_requests': {
      const data = await graphqlAdminRequest<{
        admin_support_requests: { value: unknown }
      }>(
        `query AdminSupportRequests($limit: Int!) {
          admin_support_requests(args: { p_limit: $limit }) {
            value
          }
        }`,
        { limit: action.limit ?? 50 },
      )

      return data.admin_support_requests.value
    }
    case 'meal_photo_usage':
      return readPhotoMonthSummary(startOfUtcMonth(), photoMonthlyBudgetMicroUsd())
    case 'app_funnel': {
      const data = await graphqlAdminRequest<{ app_funnel_daily: unknown[] }>(
        `query AdminAppFunnel($from: date!, $to: date!) {
          app_funnel_daily(where: { day: { _gte: $from, _lte: $to } }) {
            platform
            step
            count
          }
        }`,
        { from: action.from, to: action.to },
      )

      return data.app_funnel_daily
    }
    case 'client_errors': {
      // Purge aussi à la lecture : sans nouvelle erreur, l'enregistrement ne purge rien.
      const before = new Date(Date.now() - CLIENT_ERROR_RETENTION_DAYS * 86_400_000).toISOString()
      await graphqlAdminRequest(
        `mutation PurgeClientErrors($before: timestamptz!) {
          delete_client_errors(where: { last_seen_at: { _lt: $before } }) { affected_rows }
        }`,
        { before },
      )
      const data = await graphqlAdminRequest<{ client_errors: unknown[] }>(
        `query AdminClientErrors {
          client_errors(order_by: { last_seen_at: desc }, limit: 50) {
            fingerprint
            platform
            source
            message
            stack
            route
            app_version
            count
            first_seen_at
            last_seen_at
          }
        }`,
      )

      return data.client_errors
    }
  }
}

export default async function adminKpi(req: FunctionRequest, res: FunctionResponse) {
  if (handleFunctionCorsPreflight(req, res)) {
    return
  }

  applyFunctionCors(req, res)

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  const accessToken = readBearerToken(req.headers)
  if (!accessToken) {
    res.status(401).json({ error: 'Non authentifié.' })
    return
  }

  try {
    await assertProfileIsAdmin(accessToken)
    const action = parseAction(req.body)
    const value = await handleAction(action)
    res.status(200).json({ value })
  } catch (error) {
    if (error instanceof AdminKpiError) {
      res.status(error.statusCode).json({ error: error.message })
      return
    }

    const message = error instanceof Error ? error.message : 'Erreur admin KPI.'
    res.status(500).json({ error: message })
  }
}
