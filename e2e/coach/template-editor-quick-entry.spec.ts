import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { blockGraphqlMutations } from '../helpers/graphql-guard'
import { NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

/**
 * Modèle de séance coach : saisie rapide « séries × reps » et réordonnancement des
 * exercices sans glisser-déposer (boutons Monter / Descendre). Le modèle reçoit un
 * second exercice simulé ; aucune mutation n'atteint le serveur.
 */
const coachAccount = readLocalCoachTestAccount()

type TemplateExercise = {
  id: string
  sort_order: number
  exercise_id: string
  exercise: { id: string; name: string; name_fr: string | null }
} & Record<string, unknown>

/** Ajoute un 2ᵉ exercice (copie du 1er, renommée) au modèle ouvert. */
async function withSecondExercise(page: Page) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    if (!route.request().postData()?.includes('GetWorkoutTemplate(')) {
      await route.fallback()
      return
    }
    const response = await route.fetch()
    const body = (await response.json()) as {
      data?: { workout_templates_by_pk?: { workout_template_exercises: TemplateExercise[] } | null }
    }
    const lines = body.data?.workout_templates_by_pk?.workout_template_exercises
    if (lines && lines.length === 1) {
      const first = lines[0]!
      lines[0] = { ...first, exercise: { ...first.exercise, name: 'Alpha E2E', name_fr: 'Alpha E2E' } }
      lines.push({
        ...first,
        id: '00000000-0000-4000-8000-0000000e2e02',
        sort_order: first.sort_order + 1,
        exercise_id: '00000000-0000-4000-8000-0000000e2e03',
        exercise: {
          ...first.exercise,
          id: '00000000-0000-4000-8000-0000000e2e03',
          name: 'Bravo E2E',
          name_fr: 'Bravo E2E',
        },
      })
    }
    await route.fulfill({ response, json: body })
  })
}

async function openSeedTemplate(page: Page) {
  await loginWithLocalCoachAccount(page, coachAccount!)
  await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
  await page.goto('/coach/programs?tab=modeles')
  await page.getByPlaceholder('Nom, exercice…').fill('Séance du jour')
  const edit = page.getByRole('button', { name: /^Modifier E2E — Séance du jour/ }).first()
  await expect(edit.or(page.getByText(/Aucun modèle/))).toBeVisible({ timeout: 30_000 })
  test.skip((await edit.count()) === 0, 'Modèle « E2E — Séance du jour » absent du compte coach')
  await edit.click()
  await prepareStablePage(page)
}

test.describe('modèle de séance coach — saisie rapide et ordre', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('« 4x8-12 @ 60 kg » remplace les séries ; une saisie invalide est signalée', async ({
    page,
  }) => {
    const mutations = await blockGraphqlMutations(page)
    await openSeedTemplate(page)

    const quick = page.getByLabel('Saisie rapide').first()
    await expect(quick).toBeVisible({ timeout: 30_000 })
    await quick.fill('quatre fois huit')
    await quick.press('Enter')
    await expect(quick).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('Format non compris', { exact: false }).first()).toBeVisible()

    await quick.fill('4x8-12 @ 60 kg')
    await quick.press('Enter')
    await expect(quick).toHaveValue('')
    await expect(quick).toHaveAttribute('aria-invalid', 'false')
    await expect(page.getByRole('button', { name: 'Options série 4' }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Options série 5' })).toHaveCount(0)
    await expect(page.getByText('8–12').first()).toBeVisible()
    // Rien n'est enregistré avant « Enregistrer ».
    expect(mutations.filter((m) => /Template/.test(m.name))).toHaveLength(0)
  })

  test('« Descendre » change l’ordre des exercices au clavier', async ({ page }) => {
    await blockGraphqlMutations(page)
    await withSecondExercise(page)
    await openSeedTemplate(page)

    await page.getByRole('button', { name: 'Actions exercice' }).first().click()
    await page.getByRole('menuitem', { name: "Changer l'ordre" }).click()
    const drawer = page.getByRole('dialog', { name: 'Réorganiser les exercices' })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByRole('button', { name: 'Monter Alpha E2E' })).toBeDisabled()

    const down = drawer.getByRole('button', { name: 'Descendre Alpha E2E' })
    await down.focus()
    await page.keyboard.press('Enter')
    await expect(drawer.getByText('Alpha E2E : position 2 sur 2')).toBeAttached()
    // Focus conservé sur la ligne déplacée (en bas : le bouton « Monter »).
    await expect(drawer.getByRole('button', { name: 'Monter Alpha E2E' })).toBeFocused()
    const names = await drawer.locator('p.truncate').allInnerTexts()
    expect(names.map((name) => name.trim())).toEqual(['Bravo E2E', 'Alpha E2E'])
  })
})
