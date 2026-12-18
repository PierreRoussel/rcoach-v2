import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { blockGraphqlMutations } from '../helpers/graphql-guard'
import { prepareStablePage } from '../helpers/stable'

/**
 * Modèle de séance coach : saisie rapide « séries × reps ». Aucune mutation n'atteint
 * le serveur.
 */
const coachAccount = readLocalCoachTestAccount()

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

test.describe('modèle de séance coach — saisie rapide', () => {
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
})
