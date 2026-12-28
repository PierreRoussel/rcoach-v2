import { enrichExerciseContent } from './_exercise/enrich.ts'
import { readUserIdFromAccessToken } from './_billing/auth.ts'
import { consumePersistentRateLimit } from './_agent/rate-limit.ts'
import { decideEnrichAccess } from './_exercise/enrich-access.ts'
import { graphqlAdminRequest, updateExerciseContent } from './_exercise/hasura.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
}

function readBearerToken(headers: FunctionRequest['headers']): string | null {
  const raw = headers.authorization ?? headers.Authorization
  const value = Array.isArray(raw) ? raw[0] : raw
  if (!value?.startsWith('Bearer ')) {
    return null
  }

  return value.slice('Bearer '.length).trim()
}

function readExerciseId(body: unknown): string | null {
  const payload =
    typeof body === 'string'
      ? (() => {
          try {
            return JSON.parse(body) as unknown
          } catch {
            return null
          }
        })()
      : body

  if (!payload || typeof payload !== 'object') {
    return null
  }

  const exerciseId = (payload as { exerciseId?: unknown }).exerciseId
  return typeof exerciseId === 'string' && exerciseId.trim() ? exerciseId.trim() : null
}

export default async (req: FunctionRequest, res: FunctionResponse) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  const accessToken = readBearerToken(req.headers)
  if (!accessToken) {
    res.status(401).json({ error: 'Missing bearer token.' })
    return
  }

  // Audit sécurité M6 : jeton vérifié avant toute lecture ou écriture.
  const userId = await readUserIdFromAccessToken(accessToken)
  if (!userId) {
    res.status(401).json({ error: 'Invalid or expired token.' })
    return
  }

  const exerciseId = readExerciseId(req.body)
  if (!exerciseId) {
    res.status(400).json({ error: 'Missing exerciseId.' })
    return
  }

  let authorized = false
  try {
    const data = await graphqlAdminRequest<{
      exercises_by_pk: { id: string; created_by: string | null } | null
      profiles_by_pk: { role: string | null } | null
    }>(
      `query VerifyEnrichAccess($id: uuid!, $userId: uuid!) {
        exercises_by_pk(id: $id) {
          id
          created_by
        }
        profiles_by_pk(id: $userId) {
          role
        }
      }`,
      { id: exerciseId, userId },
    )

    const access = decideEnrichAccess(
      data.exercises_by_pk,
      userId,
      data.profiles_by_pk?.role === 'admin',
    )
    if (!access.ok) {
      res.status(access.status).json({ error: access.error })
      return
    }

    const rate = await consumePersistentRateLimit(`enrich-exercise-content:${userId}`, {
      limit: 20,
      windowMs: 60 * 60_000,
    })
    if (!rate.ok) {
      res.status(429).json({ error: 'Trop de demandes, réessaie plus tard.' })
      return
    }

    authorized = true
    const result = await enrichExerciseContent(exerciseId)
    res.status(200).json({ ok: true, exerciseId, ...result })
  } catch (error) {
    // Statut « failed » seulement si l'appelant avait le droit d'enrichir cet exercice.
    if (authorized) {
      try {
        await updateExerciseContent(exerciseId, { content_status: 'failed' })
      } catch {
        // Best effort status update.
      }
    }

    console.error('[enrich-exercise-content]', error)
    res.status(500).json({ error: 'Enrichissement impossible pour le moment.' })
  }
}
