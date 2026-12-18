import type { Page } from '@playwright/test'

/** Endpoint GraphQL Nhost (`…/v1`) ou proxy local (`…/v1/graphql`). */
const GRAPHQL_ENDPOINT = /\/v1(\/graphql)?$/

export type CapturedMutation = {
  name: string
  variables: Record<string, unknown>
}

/**
 * Intercepte toutes les mutations GraphQL : aucune écriture sur les comptes de test.
 * `respond` fournit la réponse `data` d'une mutation donnée (sinon `{}`).
 * À appeler avant les autres `page.route` (les routes ajoutées ensuite passent en premier
 * et retombent ici via `route.fallback()`).
 */
export async function blockGraphqlMutations(
  page: Page,
  respond: (mutation: CapturedMutation) => Record<string, unknown> | undefined = () => undefined,
): Promise<CapturedMutation[]> {
  const captured: CapturedMutation[] = []
  await page.route(GRAPHQL_ENDPOINT, async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback()
      return
    }
    const payload =
      (route.request().postDataJSON() as {
        query?: string
        variables?: Record<string, unknown>
      } | null) ?? {}
    const query = payload.query ?? ''
    if (!/^\s*mutation\b/.test(query)) {
      await route.fallback()
      return
    }
    const mutation = {
      name: query.match(/mutation\s+(\w+)/)?.[1] ?? 'mutation',
      variables: payload.variables ?? {},
    }
    captured.push(mutation)
    await route.fulfill({ json: { data: respond(mutation) ?? {} } })
  })
  return captured
}
