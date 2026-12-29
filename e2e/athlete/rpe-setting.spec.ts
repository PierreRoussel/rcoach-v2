import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { blockGraphqlMutations } from '../helpers/graphql-guard'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'
import { writeActiveDraft } from '../helpers/workout-draft'

/** Réglage du RPE depuis la séance et le profil. Écritures simulées : le compte est réel. */
const account = readLocalTestAccount()

/** Profil dont `rpe_enabled` suit les mutations interceptées ; `refuse` simule un serveur en erreur. */
async function mockRpePreference(page: Page, { refuse = false } = {}) {
  const state = { enabled: false }
  const mutations = await blockGraphqlMutations(page)
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const payload = route.request().postDataJSON() as {
      query?: string
      variables?: { changes?: { rpe_enabled?: boolean } }
    } | null
    const query = payload?.query ?? ''
    if (!query.includes('rpe_enabled')) return route.fallback()
    if (/^\s*mutation\b/.test(query)) {
      const next = JSON.stringify(payload?.variables ?? {}).match(/"rpe_enabled":(true|false)/)?.[1]
      if (next && refuse) return route.fulfill({ status: 500, body: 'erreur simulée' })
      if (next) state.enabled = next === 'true'
      return route.fallback()
    }
    const response = await route.fetch()
    const body = (await response.text()).replace(
      /"rpe_enabled"\s*:\s*(true|false)/g,
      `"rpe_enabled":${state.enabled}`,
    )
    return route.fulfill({ response, body })
  })
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
  return { state, mutations }
}

async function openSession(page: Page, targetRpe: number | null = null) {
  await page.goto('/app/sessions?tab=history')
  await dismissAccountDialogs(page)
  await writeActiveDraft(page, {
    id: 'current',
    title: 'E2E RPE',
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    sessionMode: 'circuit',
    defaultRestSeconds: 60,
    activeStepIndex: 0,
    lastCompletedStep: null,
    sourceTemplateId: null,
    exercises: [
      {
        lineKey: 'e2e-rpe-line',
        exerciseId: '00000000-0000-4000-8000-0000000000c1',
        exerciseName: 'Squat',
        exerciseNameFr: 'Squat',
        muscleGroup: 'legs',
        equipment: 'barbell',
        trackingMode: 'weighted',
        defaultRestSeconds: 60,
        sets: [0, 1].map((setIndex) => ({
          setIndex,
          setType: 'normal',
          weightKg: 100,
          reps: 5,
          targetRpe,
          restSeconds: 60,
          completedAt: null,
        })),
      },
    ],
  })
  await page.goto('/app/workout/active')
  await prepareStablePage(page)
  await dismissAccountDialogs(page)
  await expect(page.locator('[data-circuit-step-key="0:0"]')).toBeVisible({ timeout: 30_000 })
}

const rpeSwitch = (page: Page) => page.getByRole('switch', { name: 'Suivi du RPE' })
const rpeFields = (page: Page) => page.getByRole('combobox', { name: 'RPE' })

test.describe('réglage du RPE', () => {
  test.skip(!account, 'Pas de compte de test — skip réglage du RPE')

  test.afterEach(async ({ page }) => {
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  })

  test('s’active et se masque depuis la séance, et le profil suit', async ({ page }) => {
    const { state } = await mockRpePreference(page)
    await openSession(page)

    await expect(rpeSwitch(page)).toBeInViewport()
    await expect(rpeSwitch(page)).not.toBeChecked()
    await expect(rpeFields(page)).toHaveCount(0)

    await rpeSwitch(page).click()
    await expect(rpeSwitch(page)).toBeChecked()
    await expect(rpeFields(page)).toHaveCount(2)
    await expect.poll(() => state.enabled).toBe(true)

    await page.goto('/app/profile')
    await expect(rpeSwitch(page)).toBeChecked({ timeout: 30_000 })
    await rpeSwitch(page).click()
    await expect(page.getByText('Suivi RPE désactivé.')).toBeVisible()
    await expect.poll(() => state.enabled).toBe(false)

    await page.goto('/app/workout/active')
    await expect(rpeSwitch(page)).not.toBeChecked({ timeout: 30_000 })
    await expect(rpeFields(page)).toHaveCount(0)
  })

  test('sans réseau, la colonne RPE s’affiche quand même', async ({ page, context }) => {
    await mockRpePreference(page)
    await openSession(page)
    await context.setOffline(true)
    await rpeSwitch(page).click()
    await expect(rpeFields(page)).toHaveCount(2)
    await context.setOffline(false)
    await expect(rpeSwitch(page)).toBeChecked()
  })

  test('enregistrement refusé : le réglage revient, avec un message', async ({ page }) => {
    await mockRpePreference(page, { refuse: true })
    await openSession(page)
    await rpeSwitch(page).click()
    await expect(page.locator('[data-sonner-toast]')).toBeVisible({ timeout: 20_000 })
    await expect(rpeSwitch(page)).not.toBeChecked()
    await expect(rpeFields(page)).toHaveCount(0)
  })

  test('cible RPE du coach : colonne affichée, sans interrupteur inutile', async ({ page }) => {
    await mockRpePreference(page)
    await openSession(page, 8)
    await expect(page.getByLabel(/^RPE/).first()).toBeVisible()
    await expect(rpeSwitch(page)).toHaveCount(0)
  })
})
