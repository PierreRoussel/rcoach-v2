import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('catalogue modèles de séance', () => {
  test('index public modeles-seance', async ({ page }) => {
    await page.goto('/modeles-seance')
    await prepareStablePage(page)

    await expect(
      page.getByRole('heading', { level: 1, name: /modèles de séance/i }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: /full body débutant/i })).toBeVisible()
  })

  test('fiche SEO détail par slug', async ({ page }) => {
    await page.goto('/modeles-seance/full-body-debutant-30')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1, name: /full body débutant/i })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: /exercices/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /utiliser dans l'app/i })).toBeVisible()
  })

  test('app sessions affiche la section Modèles RCoach', async ({ page }) => {
    test.skip(!account, 'Pas de .local/test-account.md')

    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { name: /modèles rcoach/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /ajouter/i }).first()).toBeVisible()
  })
})