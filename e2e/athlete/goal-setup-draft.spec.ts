import { expect, test, type Page } from '@playwright/test'

import { mockFreshAthlete } from '../helpers/athlete-empty'
import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Première configuration de l'objectif : les informations saisies ne sont jamais redemandées,
 * que l'assistant soit quitté en route, l'app fermée, ou la lecture en échec. Compte neuf
 * simulé en mémoire : aucune écriture sur le compte de test.
 */
const account = readLocalTestAccount()

type Row = Record<string, unknown>

const NOW = '2026-12-01T08:00:00Z'

async function mockAthleteStore(page: Page, initial: { measurements?: Row; entries?: Row[] } = {}) {
  const store = {
    goal: null as Row | null,
    settings: null as Row | null,
    measurements: initial.measurements ?? null,
    entries: initial.entries ?? [],
    failReads: false,
  }

  await mockFreshAthlete(page)
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const payload =
      (route.request().postDataJSON() as { query?: string; variables?: { object?: Row } } | null) ?? {}
    const name = payload.query?.match(/(?:query|mutation)\s+(\w+)/)?.[1] ?? ''
    const object = payload.variables?.object ?? {}
    const reply = (data: Row) => route.fulfill({ json: { data } })

    switch (name) {
      case 'UpsertWeightGoal':
        store.goal = { user_id: 'me', last_milestone_step: 0, created_at: NOW, updated_at: NOW, ...object }
        return reply({ insert_weight_goals_one: store.goal })
      case 'UpsertNutritionSettings':
        store.settings = { user_id: 'me', created_at: NOW, updated_at: NOW, ...store.settings, ...object }
        return reply({ insert_nutrition_settings_one: store.settings })
      case 'UpsertUserMeasurements':
        store.measurements = { user_id: 'me', waist_cm: null, updated_at: NOW, ...store.measurements, ...object }
        return reply({ insert_user_measurements_one: store.measurements })
      case 'InsertWeightEntry': {
        const entry = { id: `entry-${store.entries.length}`, user_id: 'me', logged_at: new Date().toISOString(), ...object }
        store.entries = [entry, ...store.entries]
        return reply({ insert_weight_entries_one: entry })
      }
    }

    if (!/^(GetWeightGoal|GetNutritionSettings|GetUserMeasurements|ListWeightEntries)$/.test(name)) {
      return route.fallback()
    }
    if (store.failReads) return route.fulfill({ json: { errors: [{ message: 'Could not verify JWT: JWTExpired' }] } })
    if (name === 'GetWeightGoal') return reply({ weight_goals_by_pk: store.goal })
    if (name === 'GetNutritionSettings') return reply({ nutrition_settings_by_pk: store.settings })
    if (name === 'GetUserMeasurements') return reply({ user_measurements_by_pk: store.measurements })
    return reply({ weight_entries: store.entries })
  })

  return store
}

function field(page: Page, label: string) {
  return page.getByRole('dialog').getByText(label, { exact: true }).locator('..').getByRole('textbox')
}

async function goTo(page: Page, path: string) {
  await page.locator(`a[href^="${path}"]:visible`).first().click()
  await expect(page).toHaveURL(new RegExp(`${path}(\\?|$)`))
}

test.describe('objectif : les informations saisies ne sont pas redemandées', () => {
  test.skip(!account, 'Pas de compte de test')
  test.use({ viewport: { width: 390, height: 844 } })

  test('assistant quitté en route : repris à la même étape, aussi après fermeture de l’app', async ({ page }) => {
    const store = await mockAthleteStore(page)
    await loginWithLocalAccount(page, account!)
    await goTo(page, '/app/goals')

    const dialog = page.getByRole('dialog')
    await page.getByRole('button', { name: 'Définir un objectif' }).click()
    await dialog.getByLabel('Poids cible (kg)').fill('68')
    await dialog.getByRole('button', { name: 'Continuer' }).click()
    await field(page, 'Âge').fill('41')
    await field(page, 'Taille (cm)').fill('182')
    await field(page, 'Poids (kg)').fill('72,5')
    await field(page, 'Objectif calorique journalier').fill('2050')
    await dialog.getByRole('button', { name: 'Annuler' }).click()

    // Passage par la Diète : son assistant connaît déjà les informations.
    await goTo(page, '/app/diet')
    await expect(field(page, 'Âge')).toHaveValue('41')
    await expect(field(page, 'Taille (cm)')).toHaveValue('182')
    await expect(field(page, 'Poids (kg)')).toHaveValue('72,5')
    await dialog.getByRole('button', { name: 'Plus tard' }).click()

    // Rechargement complet : équivalent d'une app fermée par Android.
    await page.goto('/app/goals')
    await page.getByRole('button', { name: 'Reprendre la configuration' }).click()
    await expect(dialog).toContainText('Étape 2 sur 4')
    await expect(field(page, 'Âge')).toHaveValue('41')
    await expect(field(page, 'Taille (cm)')).toHaveValue('182')
    await expect(field(page, 'Poids (kg)')).toHaveValue('72,5')
    await expect(field(page, 'Objectif calorique journalier')).toHaveValue('2050')

    await dialog.getByRole('button', { name: 'Continuer' }).click()
    await dialog.getByRole('button', { name: 'Continuer' }).click()
    await dialog.getByRole('button', { name: 'Définir l’objectif' }).click()
    await expect.poll(() => store.entries.length).toBe(1)
    expect(store.goal).toMatchObject({ start_weight_kg: 72.5, target_weight_kg: 68, goal_type: 'lose' })
    expect(store.entries[0]).toMatchObject({ weight_kg: 72.5 })
    expect(store.measurements).toMatchObject({ age: 41, height_cm: 182 })

    // Objectif enregistré : plus rien à configurer au retour, et le brouillon a disparu.
    await page.goto('/app/goals')
    await expect(page.getByRole('button', { name: 'Modifier l’objectif' })).toBeVisible()
    expect(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('goal-setup-draft:'))),
    ).toEqual([])
  })

  test('profil déjà rempli : l’assistant de la Diète part de ces informations', async ({ page }) => {
    await mockAthleteStore(page, {
      measurements: { user_id: 'me', sex: 'female', age: 27, height_cm: 164, waist_cm: null, updated_at: NOW },
      entries: [{ id: 'e1', user_id: 'me', weight_kg: 58.4, logged_at: NOW, source: 'manual' }],
    })
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/diet')

    await expect(field(page, 'Âge')).toHaveValue('27')
    await expect(field(page, 'Taille (cm)')).toHaveValue('164')
    await expect(field(page, 'Poids (kg)')).toHaveValue('58.4')
    await expect(page.getByRole('dialog')).toContainText('Femme')
  })

  test('lecture en échec : réessayer, au lieu de redemander l’objectif', async ({ page }) => {
    const store = await mockAthleteStore(page)
    store.goal = {
      user_id: 'me', target_weight_kg: 68, start_weight_kg: 72.5, goal_type: 'lose', last_milestone_step: 0,
      projected_completion_at: null, projection_computed_at: null, projection_weekly_rate_kg: null,
      created_at: NOW, updated_at: NOW,
    }
    store.failReads = true
    await loginWithLocalAccount(page, account!)

    await page.goto('/app/goals')
    const retry = page.getByRole('button', { name: 'Réessayer' })
    await expect(retry).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('goals-first-run')).toHaveCount(0)

    store.failReads = false
    await retry.click()
    await expect(page.getByRole('button', { name: 'Modifier l’objectif' })).toBeVisible()

    store.failReads = true
    await page.goto('/app/friends')
    await goTo(page, '/app/diet')
    await expect(page.getByRole('button', { name: 'Réessayer' }).first()).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})
