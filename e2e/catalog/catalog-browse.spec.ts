import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const categories = [
  { slug: 'hiit', title_fr: 'HIIT', subtitle_fr: null, emoji: '🔥', color: '#a34b26', banner_file_id: null, is_published: true, sort_order: 0 },
  { slug: 'musculation', title_fr: 'Musculation', subtitle_fr: 'Force', emoji: '🏋️', color: '#4a3a22', banner_file_id: null, is_published: true, sort_order: 10 },
]

function row(slug: string, title: string, category: string, level: string, duration: number, equipment: string[]) {
  return {
    id: slug,
    slug,
    title_fr: title,
    description_fr: null,
    level,
    duration_minutes: duration,
    goal_tags: [],
    sort_order: 0,
    source_workout_template_id: `src-${slug}`,
    category_slug: category,
    tagline_fr: null,
    equipment,
    focus_area: 'full_body',
    cover_file_id: null,
    is_featured: true,
    published_at: '2026-12-01T00:00:00Z',
    source_workout_template: { workout_template_exercises: [{ exercise: { muscle_group: 'legs', name: 'Burpees', name_fr: 'Burpees' } }] },
  }
}

const templates = [
  row('tabata-e2e', 'Tabata e2e', 'hiit', 'intermediaire', 20, ['aucun']),
  row('push-e2e', 'Push e2e', 'musculation', 'debutant', 55, ['barre']),
  row('legs-e2e', 'Legs e2e', 'musculation', 'avance', 60, ['barre']),
]

const collections = [
  {
    slug: 'brule-e2e',
    title_fr: 'Brûle e2e',
    subtitle_fr: null,
    kicker_fr: 'Collection du mois',
    cta_label_fr: null,
    color: '#a34b26',
    banner_file_id: null,
    starts_at: null,
    ends_at: null,
    is_published: true,
    sort_order: 0,
    items: [{ template_slug: 'tabata-e2e', sort_order: 0 }],
  },
]

async function mockCatalog(page: Page) {
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('ListCatalogBrowse')) {
      await route.fulfill({
        json: { data: { catalog_categories: categories, catalog_collections: collections, catalog_session_templates: templates } },
      })
      return
    }
    if (body.includes('ListMyCatalogFavorites')) {
      await route.fulfill({ json: { data: { catalog_favorites: [] } } })
      return
    }
    if (body.includes('AddCatalogFavorite')) {
      await route.fulfill({ json: { data: { insert_catalog_favorites_one: { template_slug: 'push-e2e' } } } })
      return
    }
    await route.continue()
  })
}

test.describe('catalogue v2 (catégories, collections, filtres)', () => {
  test.skip(!account, 'Pas de .local/test-account.md')

  test('accueil : bannière, catégorie, recherche, filtres, favori', async ({ page }, testInfo) => {
    await mockCatalog(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/catalogue')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1, name: 'Catalogue' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Découvrir la collection : Brûle e2e' })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('catalog-home.png'), fullPage: true })

    // Bannière → liste de la collection
    await page.getByRole('button', { name: 'Découvrir la collection : Brûle e2e' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Brûle e2e' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Voir la séance/ })).toHaveCount(1)
    await page.getByRole('link', { name: 'Retour au catalogue' }).click()

    // Catégorie
    await page.getByRole('group', { name: 'Catégories' }).getByRole('button', { name: /Musculation/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Musculation' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: '2 séances' })).toBeVisible()

    // Filtres : niveau débutant
    await page.getByRole('button', { name: /Filtres/ }).click()
    await page.getByRole('button', { name: 'Débutant', exact: true }).click()
    await page.getByRole('button', { name: 'Voir 1 séance' }).click()
    await expect(page.getByRole('link', { name: 'Voir la séance : Push e2e' })).toBeVisible()

    // Recherche sans résultat
    await page.getByRole('searchbox').fill('introuvable')
    await expect(page.getByText('Aucune séance ne correspond.')).toBeVisible()
  })
})
