import type { Page } from '@playwright/test'

import { blockGraphqlMutations } from './graphql-guard'
import { NHOST_GRAPHQL_URL } from './stable'

/** Agrégat Hasura vide : `count` à 0, autres champs (`sum`, `max`…) à null. */
function emptyAggregate(aggregate: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = { count: 0 }
  if (aggregate && typeof aggregate === 'object') {
    for (const key of Object.keys(aggregate)) if (key !== 'count') out[key] = null
  }
  return out
}

/**
 * Racines d'une réponse GraphQL vidées : listes → [], agrégats → 0, `*_by_pk` → null
 * (ligne absente). Les autres valeurs (scalaires, fonctions SQL) sont conservées.
 */
export function emptyRoots(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) out[key] = []
    else if (value && typeof value === 'object' && 'aggregate' in value) {
      out[key] = { aggregate: emptyAggregate((value as { aggregate: unknown }).aggregate), nodes: [] }
    } else if (key.endsWith('_by_pk')) out[key] = null
    else out[key] = value
  }
  return out
}

/**
 * Compte « neuf » simulé : aucune écriture (mutations interceptées) et aucun compte créé.
 * Les lectures dont le nom correspond à `keepReal` (profil, catalogues publics…) restent
 * réelles ; `override` fournit une réponse `data` fixe pour une requête ; toutes les autres
 * lectures réelles sont vidées par `emptyRoots`.
 */
export async function mockEmptyAccountReads(
  page: Page,
  {
    keepReal,
    override = () => undefined,
  }: { keepReal: RegExp; override?: (name: string) => Record<string, unknown> | undefined },
): Promise<void> {
  await blockGraphqlMutations(page)
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    if (/^\s*mutation\b/.test(query)) {
      await route.fallback()
      return
    }
    const name = query.match(/query\s+(\w+)/)?.[1] ?? ''
    const data = override(name)
    if (data) {
      await route.fulfill({ json: { data } })
      return
    }
    if (keepReal.test(name)) {
      await route.fallback()
      return
    }
    try {
      const response = await route.fetch()
      const json = (await response.json()) as { data?: Record<string, unknown> | null }
      await route.fulfill({
        response,
        json: json.data ? { ...json, data: emptyRoots(json.data) } : json,
      })
    } catch (error) {
      // Requête encore en vol quand le test se termine (page fermée) : rien à vider.
      if (!/Test ended|closed|disposed/i.test(String(error))) throw error
    }
  })
}
