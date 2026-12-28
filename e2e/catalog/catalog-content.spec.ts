import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { readSeededCatalogRows } from '../helpers/catalog-content'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()
const rows = readSeededCatalogRows()

const categories = [
  ['hiit', 'HIIT', '#a34b26'],
  ['musculation', 'Musculation', '#4a3a22'],
  ['hybride', 'Hybride', '#397059'],
  ['poids-du-corps', 'Poids du corps', '#3b6899'],
  ['mobilite', 'Mobilité', '#a24955'],
  ['cardio', 'Cardio', '#8c5b12'],
].map(([slug, title_fr, color], index) => ({
  slug,
  title_fr,
  color,
  subtitle_fr: null,
  emoji: null,
  banner_file_id: null,
  is_published: true,
  sort_order: index,
}))

/** Contenu de la migration servi à l'app, sans dépendre de son déploiement. */
async function mockCatalog(page: Page) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('ListCatalogBrowse')) {
      await route.fulfill({
        json: { data: { catalog_categories: categories, catalog_collections: [], catalog_session_templates: rows } },
      })
      return
    }
    if (body.includes('GetCatalogSessionTemplateBySlug')) {
      const { slug } = (JSON.parse(body) as { variables: { slug: string } }).variables
      await route.fulfill({ json: { data: { catalog_session_templates: rows.filter((row) => row.slug === slug) } } })
      return
    }
    if (body.includes('ListMyCatalogFavorites')) {
      await route.fulfill({ json: { data: { catalog_favorites: [] } } })
      return
    }
    await route.fallback()
  })
}

test.describe('contenu du catalogue', () => {
  test.skip(!account, 'Pas de compte e2e')

  test.beforeEach(async ({ page }) => {
    await mockCatalog(page)
    await loginWithLocalAccount(page, account!)
  })

  test('chaque catégorie a des séances, illustrées, avec et sans matériel', async ({ page }) => {
    await page.goto('/app/catalogue')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    for (const category of categories) {
      const count = rows.filter((row) => row.category_slug === category.slug).length
      await expect(
        page.getByRole('button', { name: new RegExp(`^${category.title_fr} ${count} séances`) }),
      ).toBeVisible()
    }
    // Chaque tuile montre sa photo, réellement chargée, sous le voile de couleur.
    for (const category of categories) {
      const tile = page.getByRole('button', { name: new RegExp(`^${category.title_fr} \\d+ séances`) })
      await tile.scrollIntoViewIfNeeded()
      await expect(tile.getByTestId('catalog-cover-veil')).toBeVisible()
      await expect
        .poll(() => tile.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0)
    }
    // Lot entier publié le même jour : le badge n'apporterait rien.
    await expect(page.getByText('Nouveau', { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: /Filtres/ }).click()
    await page.getByRole('button', { name: 'Aucun matériel', exact: true }).click()
    const free = rows.filter((row) => row.equipment.includes('aucun')).length
    await expect(page.getByRole('button', { name: `Voir ${free} séances` })).toBeVisible()
    await page.getByRole('button', { name: `Voir ${free} séances` }).click()
    await expect(page.getByTestId('catalog-cover-figure').first()).toBeVisible()
  })

  test('fiche : fourchettes et consignes, puis consigne visible en séance', async ({ page }, testInfo) => {
    await page.goto('/app/catalogue/full-body-fondations-45')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    await expect(page.getByText(/8–12 reps/).first()).toBeVisible()
    await expect(page.getByTestId('catalog-exercise-note').first()).toBeVisible()

    await page.getByRole('button', { name: /Lancer la séance/ }).click()
    await expect(page).toHaveURL(/\/app\/workout\/active/)
    await expect(page.getByTestId('exercise-template-notes').first()).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('seance-active.png') })
  })

  test('une séance EMOM se lance dans le bon mode', async ({ page }, testInfo) => {
    await page.goto('/app/catalogue/emom-15-halteres')
    await dismissAccountDialogs(page)
    await expect(page.getByText(/EMOM · 15 min/)).toBeVisible()
    await page.getByRole('button', { name: /Lancer la séance/ }).click()
    await expect(page).toHaveURL(/\/app\/workout\/active/)
    await expect(page.getByTestId('catalog-template-page')).toHaveCount(0)
    await expect(page.getByText(/EMOM/).first()).toBeVisible()
    await expect(page.getByText('Thruster').first()).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('emom-actif.png') })
  })

  test('un fractionné chronométré se lance', async ({ page }, testInfo) => {
    await page.goto('/app/catalogue/4x4-norvegien')
    await dismissAccountDialogs(page)
    await page.getByRole('button', { name: /Lancer la séance/ }).click()
    await expect(page).toHaveURL(/\/app\/workout\/active/)
    await expect(page.getByTestId('exercise-template-notes').first()).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('cardio-actif.png') })
  })
})
