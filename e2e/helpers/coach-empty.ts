import type { Page } from '@playwright/test'

import { mockEmptyAccountReads } from './empty-account'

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

/**
 * Coach au premier lancement : ni client, ni invitation, ni programme, ni modèle.
 * Aucune écriture (mutations interceptées) et aucun compte créé : les lectures réelles
 * du compte coach sont vidées (listes racines → []), le profil pro est simulé.
 */
export async function mockEmptyCoachPortfolio(page: Page): Promise<void> {
  await mockEmptyAccountReads(page, {
    keepReal: KEEP_REAL,
    override: (name) =>
      name === 'MyCoachProfile' ? { coach_profiles_by_pk: FRESH_COACH_PROFILE } : undefined,
  })
}
