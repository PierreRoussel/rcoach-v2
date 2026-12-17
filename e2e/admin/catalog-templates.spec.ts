import { test, expect, type Page, type Route } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const SOURCE_TEMPLATE = { id: 'e2e-own-tpl-1', name: 'Ma séance jambes' }

const catalogEntries = [
  {
    id: 'e2e-cat-1',
    slug: 'full-body-debutant-30',
    title_fr: 'Full body débutant — 30 min',
    description_fr: 'Séance courte.',
    level: 'debutant',
    duration_minutes: 30,
    goal_tags: ['full_body'],
    sort_order: 10,
    is_published: true,
    updated_at: '2026-12-15T10:00:00.000Z',
    source_workout_template_id: 'e2e-sys-1',
    source_workout_template: {
      id: 'e2e-sys-1',
      workout_template_exercises: [{ exercise: { muscle_group: 'legs' } }],
    },
  },
  {
    id: 'e2e-cat-2',
    slug: 'gainage-express',
    title_fr: 'Gainage express',
    description_fr: null,
    level: 'intermediaire',
    duration_minutes: 15,
    goal_tags: [],
    sort_order: 20,
    is_published: false,
    updated_at: '2026-12-15T10:00:00.000Z',
    source_workout_template_id: 'e2e-sys-2',
    source_workout_template: {
      id: 'e2e-sys-2',
      workout_template_exercises: [{ exercise: { muscle_group: 'core' } }],
    },
  },
]

type SaveCall = Record<string, unknown>

/**
 * Compte de test promu admin côté client (réponse profil modifiée) + catalogue figé :
 * rien n'est écrit sur le backend, les mutations admin sont interceptées.
 */
async function mockAdminCatalog(page: Page, saveCalls: SaveCall[], presentationCalls: SaveCall[] = []) {
  await page.route(/graphql/, async (route: Route) => {
    const body = route.request().postData() ?? ''

    if (/query GetMyProfile/.test(body)) {
      const response = await route.fetch()
      const json = await response.json()
      for (const profile of json?.data?.profiles ?? []) {
        profile.role = 'admin'
      }
      await route.fulfill({ response, json })
      return
    }
    if (body.includes('ListAdminCatalogSessionTemplates')) {
      await route.fulfill({ json: { data: { catalog_session_templates: catalogEntries } } })
      return
    }
    if (body.includes('ListMyWorkoutTemplates')) {
      await route.fulfill({
        json: {
          data: {
            workout_templates: [
              {
                ...SOURCE_TEMPLATE,
                folder_name: null,
                created_at: '2026-12-15T10:00:00.000Z',
                updated_at: '2026-12-15T10:00:00.000Z',
                default_rest_seconds: 90,
                share_token: null,
                session_mode: 'circuit',
                emom_interval_seconds: null,
                emom_total_minutes: null,
                workout_template_exercises: [],
              },
            ],
          },
        },
      })
      return
    }
    if (body.includes('GetTemplateExerciseVisibility')) {
      await route.fulfill({
        json: {
          data: {
            workout_templates_by_pk: {
              id: SOURCE_TEMPLATE.id,
              workout_template_exercises: [
                { exercise: { name: 'Squat', name_fr: 'Squat', is_public: true } },
              ],
            },
          },
        },
      })
      return
    }
    if (body.includes('AdminUpdateCatalogTemplatePresentation')) {
      presentationCalls.push(JSON.parse(body).variables as SaveCall)
      await route.fulfill({ json: { data: { update_catalog_session_templates: { affected_rows: 1 } } } })
      return
    }
    if (body.includes('AdminSaveCatalogTemplate')) {
      const variables = JSON.parse(body).variables as SaveCall
      saveCalls.push(variables)
      await route.fulfill({
        json: {
          data: {
            admin_save_catalog_template: {
              id: 'e2e-saved',
              slug: variables.slug,
              title_fr: variables.titleFr,
              is_published: variables.isPublished,
            },
          },
        },
      })
      return
    }
    await route.continue()
  })
}

test.describe('dashboard admin — catalogue de séances', () => {
  test.skip(!account, 'Pas de .local/test-account.md')

  test('publie un modèle perso dans le catalogue et publie un brouillon', async ({ page }) => {
    const saveCalls: SaveCall[] = []
    const presentationCalls: SaveCall[] = []
    await mockAdminCatalog(page, saveCalls, presentationCalls)
    await loginWithLocalAccount(page, account!)
    await page.goto('/coach/admin?tab=catalog')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    await expect(page.getByText('Catalogue de séances')).toBeVisible()
    const table = page.locator('table')
    await expect(table.getByText('Full body débutant — 30 min')).toBeVisible()
    await expect(table.getByText('Brouillon')).toBeVisible()

    await page.getByRole('button', { name: 'Nouveau modèle' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nouveau modèle du catalogue' })
    await expect(dialog).toBeVisible()

    await dialog.getByRole('combobox', { name: 'Modèle à publier' }).click()
    await page.getByRole('option', { name: SOURCE_TEMPLATE.name }).click()
    await expect(dialog.getByLabel('Titre affiché')).toHaveValue(SOURCE_TEMPLATE.name)
    await expect(dialog.getByLabel('Slug (URL publique)')).toHaveValue('ma-seance-jambes')

    await dialog.getByLabel('Durée (min)').fill('20')
    await dialog.getByRole('button', { name: 'Force' }).click()
    await dialog.getByRole('switch', { name: 'Réservée Premium' }).click()
    await dialog.getByRole('button', { name: 'Publier' }).click()

    await expect(page.getByText('« Ma séance jambes » est publié dans le catalogue.')).toBeVisible()
    expect(saveCalls[0]).toMatchObject({
      slug: 'ma-seance-jambes',
      titleFr: 'Ma séance jambes',
      level: 'debutant',
      durationMinutes: 20,
      goalTags: ['force'],
      sortOrder: 30,
      isPublished: true,
      sourceTemplateId: SOURCE_TEMPLATE.id,
    })
    expect(presentationCalls[0]).toMatchObject({ slug: 'ma-seance-jambes', set: { is_premium: true } })

    await page.getByRole('button', { name: 'Publier Gainage express' }).click()
    await expect(page.getByText('« Gainage express » publié.')).toBeVisible()
    expect(saveCalls[1]).toMatchObject({
      slug: 'gainage-express',
      isPublished: true,
      sourceTemplateId: null,
    })
  })
})
