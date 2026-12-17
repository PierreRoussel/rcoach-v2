import { test, expect, type Page, type Route } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'

const account = readLocalTestAccount()

/**
 * Onboarding coach (`/coach/bienvenue`) : rôle forcé à `athlete` et `coach_profiles`
 * simulé côté navigateur — le compte de test n'est jamais modifié.
 */
async function mockOnboardingBackend(page: Page) {
  const state = {
    role: 'athlete',
    roleUpdates: 0,
    row: null as Record<string, unknown> | null,
    upserts: 0,
  }

  await page.route(/graphql/, async (route: Route) => {
    const raw = route.request().postData() ?? ''
    const body = raw ? (JSON.parse(raw) as { query?: string; variables?: Record<string, unknown> }) : {}
    const query = body.query ?? ''
    const json = (data: unknown) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })

    if (query.includes('MyCoachProfile')) return json({ coach_profiles_by_pk: state.row })
    if (query.includes('UpsertCoachProfile')) {
      state.upserts += 1
      state.row = {
        ...(state.row ?? { onboarding_completed_at: null }),
        ...(body.variables?.object as object),
      }
      return json({ insert_coach_profiles_one: state.row })
    }
    if (query.includes('CompleteCoachOnboarding')) {
      state.row = { ...state.row, onboarding_completed_at: body.variables?.at }
      return json({ update_coach_profiles_by_pk: state.row })
    }
    if (query.includes('UpdateMyProfile')) {
      const role = (body.variables?.changes as { role?: string } | undefined)?.role
      if (role) {
        state.role = role
        state.roleUpdates += 1
        return json({ update_profiles_by_pk: { id: 'me', role } })
      }
    }
    if (query.includes('GetMyProfile')) {
      const response = await route.fetch()
      const data = (await response.json()) as { data?: { profiles?: Array<{ role: string }> } }
      if (data.data?.profiles?.[0]) data.data.profiles[0].role = state.role
      return route.fulfill({ response, json: data })
    }
    return route.fallback()
  })

  return state
}

test.describe('onboarding coach', () => {
  test('/coach/bienvenue sans session → login avec retour', async ({ page }) => {
    await page.goto('/coach/bienvenue')
    await expect(page).toHaveURL(/\/auth\/login\?returnTo=%2Fcoach%2Fbienvenue/, { timeout: 30_000 })
  })

  test.describe('athlète qui active', () => {
    test.skip(!account, 'Pas de compte de test dans .local/test-account.md')

    test('parcours complet : rôle both seulement à la fin, reprise après rechargement', async ({
      page,
    }) => {
      const state = await mockOnboardingBackend(page)
      await loginWithLocalAccount(page, account!)

      // Intention d'activation → onboarding (pas de rôle posé).
      await page.goto('/coach?activate=1')
      await expect(page).toHaveURL(/\/coach\/bienvenue$/, { timeout: 30_000 })
      await expect(page.getByTestId('coach-onboarding-step-bienvenue')).toBeVisible()
      await expect(page.getByText(/Connecté·e en tant que/)).toBeVisible()
      await page.keyboard.press('Enter')

      // Identité : nom obligatoire (message inline doux).
      const name = page.locator('#ob-display-name')
      await expect(name).toBeVisible()
      await name.fill('')
      await page.getByTestId('coach-onboarding-primary').click()
      await expect(page.getByRole('alert')).toContainText('Indiquez le nom')
      await name.fill('Coach E2E')
      await page.locator('#ob-business').fill('Studio E2E')
      await page.getByTestId('coach-onboarding-primary').click()

      // Métier : ≥ 1 obligatoire, 3 max.
      await expect(page.getByTestId('coach-onboarding-step-metier')).toBeVisible()
      await page.getByTestId('coach-onboarding-primary').click()
      await expect(page.getByRole('alert')).toContainText('au moins une spécialité')
      await page.getByRole('checkbox', { name: 'Musculation / force' }).click()
      await page.getByRole('checkbox', { name: 'Running / endurance' }).click()
      await page.keyboard.press('1') // Préparation physique
      await page.getByRole('checkbox', { name: 'CrossTraining / HIIT' }).click()
      await expect(page.getByRole('alert')).toContainText('3 choix maximum')
      await page.getByTestId('coach-onboarding-primary').click()

      // Reprise : rechargement sur l'étape profil avec les réponses.
      await expect(page.getByTestId('coach-onboarding-step-profil')).toBeVisible()
      await page.reload()
      await expect(page.getByTestId('coach-onboarding-step-profil')).toBeVisible({ timeout: 30_000 })
      await expect(page.getByText('Facultatif')).toBeVisible()
      await page.getByRole('radio', { name: /Je me lance/ }).click()
      await page.getByRole('radio', { name: 'Les deux' }).click()
      await page.getByTestId('coach-onboarding-primary').click()

      // Activité : « Rien » exclusif ; étape passée.
      await page.getByRole('checkbox', { name: 'Excel / Sheets' }).click()
      await page.getByRole('checkbox', { name: 'Rien' }).click()
      await expect(page.getByRole('checkbox', { name: 'Excel / Sheets' })).toHaveAttribute('aria-checked', 'false')
      await page.getByRole('radio', { name: '16–40' }).click()
      await page.getByTestId('coach-onboarding-primary').click()

      // Source : passée → fin.
      await expect(page.getByTestId('coach-onboarding-primary')).toHaveText(/Terminer/)
      await page.getByRole('button', { name: 'Passer' }).click()

      await expect(page.getByTestId('coach-onboarding-step-fin')).toBeVisible()
      const steps = page.getByTestId('coach-next-steps').locator('li')
      await expect(steps).toHaveCount(3)
      await expect(steps.nth(0)).toContainText('Inviter un premier client')
      await expect(steps.nth(1)).toContainText('Créer un modèle de séance')
      await expect(steps.nth(2)).toContainText('Construire un programme')
      expect(state.roleUpdates).toBe(0)
      expect(state.upserts).toBeGreaterThan(0)
      expect(state.row?.onboarding_skipped_steps).toEqual(['source'])

      await page.getByTestId('coach-onboarding-primary').click()
      await page.waitForURL(/\/coach$/, { timeout: 30_000 })
      await expect(page.getByRole('heading', { name: 'Tableau de bord', exact: true })).toBeVisible({ timeout: 30_000 })
      expect(state.role).toBe('both')
      expect(state.row?.onboarding_completed_at).toBeTruthy()
    })
  })
})
