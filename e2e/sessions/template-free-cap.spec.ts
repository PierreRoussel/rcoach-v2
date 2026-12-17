import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const LIMIT_HEADING = 'Limite de modèles atteinte'

function fakeTemplates(prefix: string, count: number) {
  const now = new Date().toISOString()
  return Array.from({ length: count }, (_, index) => ({
    id: `00000000-0000-4000-8000-${prefix}${String(index).padStart(12 - prefix.length, '0')}`,
    name: `${prefix === 'c' ? 'Coach' : 'Perso'} ${index + 1}`,
    folder_name: null,
    created_at: now,
    updated_at: now,
    default_rest_seconds: 90,
    share_token: null,
    session_mode: 'circuit',
    emom_interval_seconds: null,
    emom_total_minutes: null,
    workout_template_exercises: [],
  }))
}

/**
 * Athlète en offre gratuite qui a aussi une bibliothèque coach. Le trigger SQL
 * `enforce_free_workout_template_cap` compte les deux bibliothèques ensemble.
 */
async function mockFreeUserTemplates(
  page: Page,
  { personal, coach, refuseInsert = false }: { personal: number; coach: number; refuseInsert?: boolean },
) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('GetMySubscription')) {
      await route.fulfill({ json: { data: { subscriptions: [] } } })
      return
    }
    if (body.includes('ReconcileMySubscription')) {
      await route.fulfill({ json: { data: { reconcile_my_subscription: [] } } })
      return
    }
    if (body.includes('ListMyWorkoutTemplates')) {
      const scope = body.includes('"coach"') ? 'coach' : 'personal'
      await route.fulfill({
        json: {
          data: {
            workout_templates:
              scope === 'coach' ? fakeTemplates('c', coach) : fakeTemplates('p', personal),
          },
        },
      })
      return
    }
    if (refuseInsert && body.includes('mutation InsertWorkoutTemplate(')) {
      await route.fulfill({
        json: {
          errors: [{ message: 'free_template_cap_reached', extensions: { code: 'unexpected' } }],
        },
      })
      return
    }
    await route.fallback()
  })
}

async function openSessions(page: Page) {
  await loginWithLocalAccount(page, account!)
  await page.goto('/app/sessions')
  await dismissAccountDialogs(page)
  await prepareStablePage(page)
}

test.describe('plafond gratuit des modèles (perso + coach)', () => {
  test('les modèles coach comptent : « Nouveau » ouvre la limite à 2 perso + 4 coach', async ({
    page,
  }) => {
    test.skip(!account, 'Pas de .local/test-account.md')

    await mockFreeUserTemplates(page, { personal: 2, coach: 4 })
    await openSessions(page)

    await expect(page.getByText('(6/6)')).toBeVisible()
    await page.getByRole('button', { name: 'Nouveau', exact: true }).click()

    await expect(page.getByRole('dialog', { name: LIMIT_HEADING })).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'Nouvelle séance' })).toHaveCount(0)
  })

  test('refus serveur à la création : modale de limite, pas d’erreur brute', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')

    await mockFreeUserTemplates(page, { personal: 1, coach: 0, refuseInsert: true })
    await openSessions(page)

    await expect(page.getByText('(1/6)')).toBeVisible()
    await page.getByRole('button', { name: 'Nouveau', exact: true }).click()

    const nameDialog = page.getByRole('dialog', { name: 'Nouvelle séance' })
    await expect(nameDialog).toBeVisible()
    await nameDialog.getByLabel('Nom').fill('E2E plafond')
    await nameDialog.getByRole('button', { name: 'Continuer' }).click()

    await expect(page.getByRole('dialog', { name: LIMIT_HEADING })).toBeVisible()
    await expect(page.getByText('free_template_cap_reached')).toHaveCount(0)
    await expect(page.getByText('database query error')).toHaveCount(0)
  })
})
