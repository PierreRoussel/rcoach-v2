import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const SLUG = 'hiit-premium-e2e'

const category = {
  slug: 'hiit',
  title_fr: 'HIIT',
  subtitle_fr: null,
  emoji: '🔥',
  color: '#a34b26',
  banner_file_id: null,
  is_published: true,
  sort_order: 0,
}

const premiumRow = {
  id: SLUG,
  slug: SLUG,
  title_fr: 'HIIT Premium e2e',
  description_fr: 'Séance réservée.',
  level: 'intermediaire',
  duration_minutes: 25,
  goal_tags: [],
  sort_order: 0,
  source_workout_template_id: 'src-premium',
  category_slug: 'hiit',
  tagline_fr: null,
  equipment: ['aucun'],
  focus_area: 'full_body',
  cover_file_id: null,
  is_featured: true,
  is_premium: true,
  published_at: '2026-12-01T00:00:00Z',
  source_workout_template: null,
}

const sourceTemplate = {
  id: 'src-premium',
  name: 'HIIT Premium e2e',
  default_rest_seconds: 60,
  session_mode: 'classic',
  emom_interval_seconds: null,
  emom_total_minutes: null,
  workout_template_exercises: [],
}

/** Catalogue figé + abonnement simulé (gratuit ou Premium actif). Le contenu d'une séance
 *  Premium est renvoyé à null pour un compte gratuit, comme le fait la permission Hasura. */
async function mockCatalog(page: Page, premium: boolean) {
  await page.route(/\/v1(\/graphql)?$/, async (route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('GetMySubscription') || body.includes('reconcile_my_subscription')) {
      const subscriptions = premium
        ? [
            {
              id: 'sub-e2e',
              user_id: 'me',
              tier: 'premium',
              status: 'active',
              billing_period: 'monthly',
              current_period_end: '2099-01-01T00:00:00Z',
              provider: 'stripe',
              provider_ref: null,
              trial_consumed_at: null,
              created_at: '2026-01-01T00:00:00Z',
              updated_at: '2026-01-01T00:00:00Z',
            },
          ]
        : []
      await route.fulfill({ json: { data: { subscriptions, reconcile_my_subscription: subscriptions } } })
      return
    }
    if (body.includes('ListCatalogBrowse')) {
      await route.fulfill({
        json: {
          data: { catalog_categories: [category], catalog_collections: [], catalog_session_templates: [premiumRow] },
        },
      })
      return
    }
    if (body.includes('ListMyCatalogFavorites')) {
      await route.fulfill({ json: { data: { catalog_favorites: [] } } })
      return
    }
    if (body.includes('GetCatalogSessionTemplateBySlug')) {
      await route.fulfill({
        json: {
          data: {
            catalog_session_templates: [
              { ...premiumRow, source_workout_template: premium ? sourceTemplate : null },
            ],
          },
        },
      })
      return
    }
    await route.continue()
  })
}

test.describe('catalogue : séances réservées Premium', () => {
  test.skip(!account, 'Pas de compte e2e')

  test('compte gratuit : séance visible avec cadenas et CTA Premium', async ({ page }, testInfo) => {
    await mockCatalog(page, false)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/catalogue')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    await page.getByRole('button', { name: /^HIIT 1 séance/ }).click()
    const card = page.getByRole('link', { name: 'Voir la séance : HIIT Premium e2e' }).first()
    await expect(card).toBeVisible()
    await expect(card.getByTestId('catalog-premium-badge')).toBeVisible()

    await card.click()
    await expect(page.getByTestId('catalog-premium-lock')).toBeVisible()
    await expect(page.getByRole('button', { name: /Lancer la séance/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Ajouter', exact: true })).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath('catalog-premium-locked.png'), fullPage: true })

    await page.getByTestId('catalog-premium-cta').click()
    await expect(page).toHaveURL(/\/app\/premium/)
  })

  test('compte Premium : la séance se lance normalement', async ({ page }) => {
    await mockCatalog(page, true)
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/catalogue/${SLUG}`)
    await dismissAccountDialogs(page)

    await expect(page.getByRole('heading', { level: 1, name: 'HIIT Premium e2e' })).toBeVisible()
    await expect(page.getByTestId('catalog-premium-lock')).toHaveCount(0)
    await expect(page.getByTestId('catalog-premium-cta')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Lancer la séance/ })).toBeEnabled()
  })
})
