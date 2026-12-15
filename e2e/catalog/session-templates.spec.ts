import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const FIXTURE_SLUG = 'haut-du-corps-intermediaire-40'
const FIXTURE_TITLE = 'Haut du corps intermédiaire — 40 min'

const fixtureExercises = [
  {
    id: 'e2e-te-1',
    sort_order: 0,
    exercise_id: 'e2e-ex-1',
    superset_id: 1,
    default_rest_seconds: 90,
    target_reps: null,
    target_weight_kg: null,
    emom_group_id: null,
    equipment: 'dumbbell',
    tracking_mode: null,
    exercise: {
      id: 'e2e-ex-1',
      name: 'Overhead Press (Dumbbell)',
      name_fr: 'Développé militaire (haltères)',
      muscle_group: 'shoulders',
      equipment: 'dumbbell',
    },
    workout_template_sets: [1, 2, 3].map((index) => ({
      set_index: index,
      weight_kg: 20,
      reps: 10,
      rest_seconds: 90,
      set_type: 'normal',
      duration_seconds: null,
    })),
  },
  {
    id: 'e2e-te-2',
    sort_order: 1,
    exercise_id: 'e2e-ex-2',
    superset_id: 1,
    default_rest_seconds: 45,
    target_reps: null,
    target_weight_kg: null,
    emom_group_id: null,
    equipment: 'bodyweight',
    tracking_mode: 'timed',
    exercise: {
      id: 'e2e-ex-2',
      name: 'Plank',
      name_fr: 'Gainage',
      muscle_group: 'core',
      equipment: 'bodyweight',
    },
    workout_template_sets: [30, 40].map((seconds, index) => ({
      set_index: index,
      weight_kg: null,
      reps: null,
      rest_seconds: 45,
      set_type: 'normal',
      duration_seconds: seconds,
    })),
  },
]

const fixtureRow = {
  id: 'e2e-catalog-1',
  slug: FIXTURE_SLUG,
  title_fr: FIXTURE_TITLE,
  description_fr: 'Épaules, dos et bras.',
  level: 'intermediaire',
  duration_minutes: 40,
  goal_tags: ['prise_masse'],
  sort_order: 20,
  source_workout_template_id: 'e2e-tpl-1',
}

/** Catalogue figé côté GraphQL : contenu déterministe et aucun modèle créé sur le compte de test. */
async function mockCatalogGraphql(page: Page) {
  await page.route(/graphql/, async (route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('ListPublishedCatalogSessionTemplates')) {
      await route.fulfill({
        json: {
          data: {
            catalog_session_templates: [
              {
                ...fixtureRow,
                source_workout_template: {
                  workout_template_exercises: fixtureExercises.map((line) => ({
                    exercise: { muscle_group: line.exercise.muscle_group },
                  })),
                },
              },
            ],
          },
        },
      })
      return
    }
    if (body.includes('GetCatalogSessionTemplateBySlug')) {
      await route.fulfill({
        json: {
          data: {
            catalog_session_templates: [
              {
                ...fixtureRow,
                source_workout_template: {
                  id: 'e2e-tpl-1',
                  name: FIXTURE_TITLE,
                  default_rest_seconds: 90,
                  session_mode: 'circuit',
                  emom_interval_seconds: null,
                  emom_total_minutes: null,
                  workout_template_exercises: fixtureExercises,
                },
              },
            ],
          },
        },
      })
      return
    }
    if (body.includes('ImportCatalogSessionTemplate')) {
      await route.fulfill({
        json: { errors: [{ message: 'free_template_cap_reached', extensions: { code: 'unexpected' } }] },
      })
      return
    }
    await route.continue()
  })
}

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

  test('app sessions : tuile Catalogue entre Mes modèles et Planning, ouvre la modale plein écran', async ({
    page,
  }, testInfo) => {
    test.skip(!account, 'Pas de .local/test-account.md')

    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    const headings = page.getByRole('heading', { level: 2 })
    const mine = headings.filter({ hasText: /^Mes modèles$/ })
    const catalog = headings.filter({ hasText: /^Catalogue$/ })
    const planning = headings.filter({ hasText: /^Planning$/ })
    await expect(catalog).toBeVisible()

    const top = async (locator: typeof catalog) => (await locator.boundingBox())!.y
    expect(await top(mine)).toBeLessThan(await top(catalog))
    expect(await top(catalog)).toBeLessThan(await top(planning))

    const tile = page.locator('[data-slot="card"]').filter({ has: catalog })
    await tile.getByRole('button', { name: 'Ouvrir' }).click()

    const dialog = page.getByRole('dialog', { name: 'Catalogue' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: /ajouter/i }).first()).toBeVisible()
    const box = await dialog.boundingBox()
    expect(box!.height).toBeGreaterThanOrEqual(page.viewportSize()!.height - 1)
    await page.screenshot({ path: testInfo.outputPath('catalog-dialog.png') })

    await dialog.getByRole('button', { name: 'Fermer' }).click()
    await expect(dialog).toBeHidden()
    await expect(tile).toHaveScreenshot('sessions-catalog-tile.png', { mask: [tile.locator('p')] })
  })

  test('app sessions : détail plein écran d\'un modèle, retour à la liste, plafond gratuit à l\'ajout', async ({
    page,
  }, testInfo) => {
    test.skip(!account, 'Pas de .local/test-account.md')

    await mockCatalogGraphql(page)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    const tile = page
      .locator('[data-slot="card"]')
      .filter({ has: page.getByRole('heading', { level: 2, name: /^Catalogue$/ }) })
    await tile.getByRole('button', { name: 'Ouvrir' }).click()

    const catalog = page.getByRole('dialog', { name: 'Catalogue' })
    await expect(catalog).toBeVisible()
    await catalog.getByRole('button', { name: `Voir le détail : ${FIXTURE_TITLE}` }).click()

    const detail = page.getByRole('dialog', { name: FIXTURE_TITLE })
    await expect(detail).toBeVisible()
    const box = await detail.boundingBox()
    expect(box!.height).toBeGreaterThanOrEqual(page.viewportSize()!.height - 1)
    await expect(detail.getByText('Circuit', { exact: true })).toBeVisible()
    await expect(detail.getByText('Repos 1 min 30')).toBeVisible()
    await expect(detail.getByRole('heading', { level: 2, name: 'Exercices (2)' })).toBeVisible()
    const lines = detail.getByRole('listitem')
    await expect(lines).toHaveCount(2)
    await expect(lines.nth(0)).toContainText('Développé militaire')
    await expect(lines.nth(0)).toContainText('3 séries · 10x20kg')
    await expect(lines.nth(1)).toContainText('2 séries · 30s, 40s')
    await expect(lines.nth(1)).toContainText('Repos 45 s')
    await page.screenshot({ path: testInfo.outputPath('catalog-detail.png') })

    await detail.getByRole('button', { name: 'Retour au catalogue' }).click()
    await expect(detail).toBeHidden()
    await expect(catalog).toBeVisible()

    // Le serveur refuse l'ajout (trigger free cap) : la modale Premium s'ouvre.
    // Si le compte de test est déjà au plafond, elle s'ouvre avant même l'appel.
    await catalog.getByRole('button', { name: `Voir le détail : ${FIXTURE_TITLE}` }).click()
    await detail.getByRole('button', { name: 'Ajouter à mes modèles' }).click()
    await expect(page.getByRole('dialog', { name: 'Limite de modèles atteinte' })).toBeVisible()
  })
})
