import { randomUUID } from 'node:crypto'

import { test, expect, type Request } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

const INSERT_COACH_CLIENT = `
  mutation InsertCoachClient($object: coach_clients_insert_input!) {
    insert_coach_clients_one(object: $object) { id }
  }
`

type GraphqlErrorBody = {
  data?: unknown
  errors?: Array<{ message: string; extensions?: { code?: string } }>
}

function isGraphqlRequest(request: Request): boolean {
  return request.method() === 'POST' && NHOST_GRAPHQL_URL.test(request.url())
}

test.describe('coach_clients insert permission', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('rejects client-supplied athlete_id and non-pending status', async ({
    page,
    request,
  }) => {
    const graphqlRequest = page.waitForRequest(
      (req) => isGraphqlRequest(req) && Boolean(req.headers().authorization),
      { timeout: 45_000 },
    )

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')

    const captured = await graphqlRequest
    const authorization = captured.headers().authorization

    // Random athlete_id: with the old permission the insert fails on the FK
    // (no row is ever written), with the fixed permission Hasura rejects the
    // field before touching the database.
    const response = await request.post(captured.url(), {
      headers: { authorization, 'content-type': 'application/json' },
      data: {
        query: INSERT_COACH_CLIENT,
        variables: {
          object: {
            invited_email: 'e2e-security@example.test',
            athlete_id: randomUUID(),
            status: 'active',
          },
        },
      },
    })

    const body = (await response.json()) as GraphqlErrorBody
    expect(body.data ?? null).toBeNull()
    expect(body.errors?.[0]?.extensions?.code).toBe('validation-failed')
    expect(body.errors?.[0]?.message).toContain('athlete_id')
  })
})
