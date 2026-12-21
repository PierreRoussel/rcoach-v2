import { test, expect } from '@playwright/test'

import { expectNoHeadingSkip } from '../helpers/seo-structure'
import { prepareStablePage } from '../helpers/stable'

const MOCK_CATALOG = {
  list_public_exercises: {
    value: [
      {
        id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        name: 'Bench Press',
        nameFr: 'Développé couché',
        muscleGroup: 'chest',
        equipment: 'barbell',
        descriptionFr: 'Exercice de base pour les pectoraux.',
        coachingCues: {
          setup: 'Scapulas serrées, pieds au sol.',
          execution: 'Descendre la barre au milieu de la poitrine.',
        },
        demoFileId: null,
        demoPosterFileId: null,
        contentStatus: 'ready',
      },
    ],
  },
}

test.describe('exercise catalog SEO', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/*graphql*/v1', async (route) => {
      const body = route.request().postDataJSON() as { query?: string }
      if (body.query?.includes('list_public_exercises')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: MOCK_CATALOG }),
        })
        return
      }

      await route.continue()
    })
  })

  test('hub screenshot and list', async ({ page }) => {
    await page.goto('/exercices')
    await prepareStablePage(page)

    await expect(page).toHaveTitle(/Bibliothèque d’exercices/i)
    await expect(page.getByTestId('exercise-catalog-list')).toBeVisible()
    await expect(page.getByRole('link', { name: /Développé couché/i })).toBeVisible()

    await expect(page).toHaveScreenshot('exercise-catalog-hub.png', {
      fullPage: true,
    })
  })

  test('hub : introduction structurée en H2 et lien vers les modèles de séance', async ({ page }) => {
    await page.goto('/exercices')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 2, name: 'Les fiches par groupe musculaire' })).toBeVisible()
    const intro = page.getByTestId('exercise-intro')
    await expect(intro.getByRole('heading', { level: 2, name: 'Comment choisir vos exercices' })).toBeVisible()
    await expect(intro.getByRole('link', { name: 'modèle de séance' })).toHaveAttribute('href', '/modeles-seance')
    await expect(page.getByRole('link', { name: 'Pectoraux', exact: true })).toHaveAttribute(
      'href',
      '/exercices/pectoraux',
    )
    await expectNoHeadingSkip(page)
  })

  test('groupe : introduction du groupe musculaire sous le H1 et H2 structurants', async ({ page }) => {
    await page.goto('/exercices/pectoraux')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1, name: /Pectoraux/ })).toBeVisible()
    await expect(page.getByText(/sollicitent le grand pectoral/)).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: /Fiches d’exercices — Pectoraux/ })).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 2, name: 'Comment choisir vos exercices de pectoraux' }),
    ).toBeVisible()
    await expect(page.getByTestId('exercise-intro').getByRole('link', { name: 'modèle de séance' })).toBeVisible()
    await expectNoHeadingSkip(page)
  })

  test('exercise detail meta and content', async ({ page }) => {
    await page.goto('/exercices/pectoraux/developpe-couche')
    await prepareStablePage(page)

    await expect(page).toHaveTitle(/Développé couché/i)
    await expect(page.getByTestId('exercise-catalog-detail')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: /Développé couché/i })).toBeVisible()
    await expect(page.getByText(/Scapulas serrées/i)).toBeVisible()

    const canonical = page.locator('link[rel="canonical"][href*="exercices"]')
    await expect(canonical).toHaveAttribute(
      'href',
      /exercices\/pectoraux\/developpe-couche\/?$/,
    )
  })

  test('old english-name URL still resolves, canonical points to the french slug', async ({
    page,
  }) => {
    await page.goto('/exercices/pectoraux/bench-press')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1, name: /Développé couché/i })).toBeVisible()
    const canonical = page.locator('link[rel="canonical"][href*="exercices"]')
    await expect(canonical).toHaveAttribute(
      'href',
      /exercices\/pectoraux\/developpe-couche\/?$/,
    )
  })
})

const MOCK_CATALOG_WITH_HOMONYM = {
  list_public_exercises: {
    value: [
      ...MOCK_CATALOG.list_public_exercises.value,
      {
        id: 'bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee',
        name: 'Incline Bench Press',
        nameFr: 'Développé incliné',
        muscleGroup: 'chest',
        equipment: 'barbell',
        descriptionFr: null,
        coachingCues: { summary: 'Cible le haut des pectoraux.', execution: 'Banc à 30°.' },
        demoFileId: null,
        demoPosterFileId: null,
        contentStatus: 'partial',
      },
      {
        // Homonyme : reçoit le slug suffixé `developpe-couche-cccccccc`.
        id: 'cccccccc-bbbb-cccc-dddd-eeeeeeeeeeee',
        name: 'Bench Press',
        nameFr: 'Développé couché',
        muscleGroup: 'chest',
        equipment: 'dumbbell',
        descriptionFr: null,
        coachingCues: { execution: 'Haltères au-dessus de la poitrine.' },
        demoFileId: null,
        demoPosterFileId: null,
        contentStatus: 'partial',
      },
    ],
  },
}

test.describe('exercise sheet enrichment', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/*graphql*/v1', async (route) => {
      const body = route.request().postDataJSON() as { query?: string }
      if (body.query?.includes('list_public_exercises')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: MOCK_CATALOG_WITH_HOMONYM }),
        })
        return
      }

      await route.continue()
    })
  })

  test('shows its facts and links other exercises of the group', async ({ page }) => {
    await page.goto('/exercices/pectoraux/developpe-couche')
    await prepareStablePage(page)

    await expect(page).toHaveTitle(/Développé couché : bien l’exécuter/i)
    const facts = page.getByTestId('exercise-catalog-facts')
    await expect(facts.getByText('Groupe musculaire')).toBeVisible()
    await expect(facts.getByText('Équipement')).toBeVisible()

    const related = page.getByTestId('exercise-catalog-related')
    await expect(related.getByRole('link', { name: /Développé incliné/i })).toBeVisible()
    // L'homonyme n'est pas proposé comme « autre exercice ».
    await expect(related.getByRole('link', { name: /Développé couché/i })).toHaveCount(0)

    await related.getByRole('link', { name: /Développé incliné/i }).click()
    await expect(page.getByRole('heading', { level: 1, name: /Développé incliné/i })).toBeVisible()
  })

  test('is citable: lead sentence, useful description, valid JSON-LD and internal links', async ({
    page,
  }) => {
    await page.goto('/exercices/pectoraux/developpe-incline')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByTestId('exercise-catalog-lead')).toHaveText(
      'Développé incliné : exercice de musculation pour les pectoraux, réalisé à la barre.',
    )
    // Description construite avec les phrases utiles du catalogue (« Banc à 30°. » est écartée).
    await expect(page.locator('meta[name="description"]').last()).toHaveAttribute(
      'content',
      'Développé incliné (pectoraux, barre) : Cible le haut des pectoraux.',
    )

    const jsonLd = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((nodes) => nodes.map((node) => JSON.parse(node.textContent ?? 'null')))
    const plan = jsonLd.find((entry) => entry?.['@type'] === 'ExercisePlan')
    expect(plan).toMatchObject({
      exerciseType: 'Musculation',
      associatedAnatomy: { '@type': 'AnatomicalStructure', name: 'Pectoraux' },
    })
    expect(plan).not.toHaveProperty('equipment')
    const crumbs = jsonLd.find((entry) => entry?.['@type'] === 'BreadcrumbList')
    expect(crumbs.itemListElement.map((item: { name: string }) => item.name)).toEqual([
      'Accueil',
      'Exercices',
      'Pectoraux',
      'Développé incliné',
    ])

    const reading = page.getByTestId('exercise-catalog-reading')
    await expect(reading.getByRole('link', { name: /Surcharge progressive/i })).toHaveAttribute(
      'href',
      '/blog/surcharge-progressive-musculation',
    )
    await expect(reading.getByRole('link', { name: /Calculateur DEJ/i })).toHaveAttribute('href', '/outils/dej')
    await expect(reading.getByRole('link', { name: /Modèles de séance/i })).toHaveAttribute(
      'href',
      '/modeles-seance',
    )
  })

  test('group page title counts its sheets, without technical status', async ({ page }) => {
    await page.goto('/exercices/pectoraux')
    await prepareStablePage(page)

    await expect(page).toHaveTitle(/^Exercices pour les pectoraux : 3 fiches expliquées/)
    const list = page.getByTestId('exercise-group-list')
    await expect(list.getByText('Barre').first()).toBeVisible()
    await expect(list.getByText(/^(ready|partial)$/)).toHaveCount(0)
  })

  test('suffixed homonym points its canonical to the base sheet', async ({ page }) => {
    await page.goto('/exercices/pectoraux/developpe-couche-cccccccc')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1, name: /Développé couché/i })).toBeVisible()
    await expect(page.getByText(/Haltères au-dessus de la poitrine/i)).toBeVisible()
    const canonical = page.locator('link[rel="canonical"][href*="exercices"]')
    await expect(canonical).toHaveAttribute('href', /exercices\/pectoraux\/developpe-couche$/)
  })
})
