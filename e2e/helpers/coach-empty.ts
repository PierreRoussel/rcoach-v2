import type { Page } from '@playwright/test'

import { blockGraphqlMutations } from './graphql-guard'
import { NHOST_GRAPHQL_URL } from './stable'

/** Profil pro d'un coach qui vient de terminer l'onboarding (muscu, 6-15 clients). */
export const FRESH_COACH_PROFILE = {
  display_name_pro: 'Coach E2E',
  business_name: null,
  specialties: ['force'],
  specialty_other: null,
  coach_type: null,
  delivery_modes: [],
  monthly_clients_range: '6-15',
  current_tools: [],
  acquisition_channel: null,
  acquisition_other: null,
  onboarding_completed_at: '2026-12-01T10:00:00.000Z',
  onboarding_skipped_steps: [],
}

/** Lectures laissées réelles : profil, abonnement, langue, catalogues publics. */
const KEEP_REAL = /^(GetMyProfile|GetMySubscription|GetMyAuthUserLocale)$|Catalog|Exercise/

function emptyRoots(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) out[key] = []
    else if (value && typeof value === 'object' && 'aggregate' in value) {
      out[key] = { aggregate: { count: 0 }, nodes: [] }
    } else out[key] = value
  }
  return out
}

/**
 * Coach au premier lancement : ni client, ni invitation, ni programme, ni modèle.
 * Aucune écriture (mutations interceptées) et aucun compte créé : les lectures réelles
 * du compte coach sont vidées (listes racines → []), le profil pro est simulé.
 */
export async function mockEmptyCoachPortfolio(page: Page): Promise<void> {
  await blockGraphqlMutations(page)
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    if (/^\s*mutation\b/.test(query)) {
      await route.fallback()
      return
    }
    const name = query.match(/query\s+(\w+)/)?.[1] ?? ''
    if (name === 'MyCoachProfile') {
      await route.fulfill({ json: { data: { coach_profiles_by_pk: FRESH_COACH_PROFILE } } })
      return
    }
    if (KEEP_REAL.test(name)) {
      await route.fallback()
      return
    }
    const response = await route.fetch()
    const json = (await response.json()) as { data?: Record<string, unknown> | null }
    await route.fulfill({
      response,
      json: json.data ? { ...json, data: emptyRoots(json.data) } : json,
    })
  })
}
