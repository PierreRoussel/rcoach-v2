import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

test.describe('admin catalogue : catégories et collections', () => {
  test.skip(!account, 'Pas de .local/test-account.md')

  test('crée une catégorie et refuse une collection publiée vide', async ({ page }) => {
    let savedCategory: unknown = null
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('GetMyProfile')) {
        const response = await route.fetch()
        const json = await response.json()
        const profile = json?.data?.profiles?.[0]
        if (profile) profile.role = 'admin'
        await route.fulfill({ json })
        return
      }
      if (body.includes('ListAdminCatalogTaxonomy')) {
        await route.fulfill({ json: { data: { catalog_categories: [], catalog_collections: [] } } })
        return
      }
      if (body.includes('ListAdminCatalogTemplatePresentation')) {
        await route.fulfill({ json: { data: { catalog_session_templates: [] } } })
        return
      }
      if (body.includes('AdminUpsertCatalogCategory')) {
        savedCategory = JSON.parse(body).variables.object
        await route.fulfill({ json: { data: { insert_catalog_categories_one: { slug: 'yoga', title_fr: 'Yoga' } } } })
        return
      }
      await route.continue()
    })

    await loginWithLocalAccount(page, account!)
    await page.goto('/coach/admin?tab=catalog')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    // Mobile : les onglets passent à la ligne au lieu d'élargir la page (sinon le
    // viewport de mise en page s'élargit et les modales débordent de l'écran).
    await expect(page.getByRole('tab', { name: 'Catégories' })).toBeVisible()
    expect(await page.evaluate(() => window.innerWidth)).toBe(page.viewportSize()!.width)

    await page.getByRole('tab', { name: 'Catégories' }).click()
    await page.getByRole('button', { name: 'Nouvelle catégorie' }).click()
    await page.getByLabel('Nom').fill('Yoga')
    await expect(page.getByLabel('Identifiant (URL)')).toHaveValue('yoga')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Catégorie « Yoga » enregistrée.')).toBeVisible()
    expect(savedCategory).toMatchObject({ slug: 'yoga', title_fr: 'Yoga', is_published: true })

    await page.getByRole('tab', { name: 'Collections & bannières' }).click()
    await page.getByRole('button', { name: 'Nouvelle collection' }).click()
    await page.getByLabel('Titre', { exact: true }).fill('Vide')
    await page.getByLabel('Publiée').click()
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Ajoutez au moins une séance avant de publier la collection.')).toBeVisible()
  })
})
