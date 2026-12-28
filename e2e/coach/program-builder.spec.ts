import { test, expect, type Page } from '@playwright/test'

import {
  loginWithLocalCoachAccount,
  readLocalCoachTestAccount,
} from '../helpers/auth'
import { mockCoachPortfolio } from '../helpers/coach-portfolio'
import { freezeClock, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

/** Below `lg` the builder shows one panel at a time (rule 31). */
function isNarrow(page: Page) {
  return (page.viewportSize()?.width ?? 1280) < 1024
}

async function openLibraryIfNarrow(page: Page) {
  if (!isNarrow(page)) {
    return
  }
  await page.getByRole('button', { name: 'Ajouter une séance' }).click()
  await expect(page.getByRole('dialog', { name: 'Bibliothèque' })).toBeVisible()
}

test.describe('coach program builder', () => {
  test('unauthenticated wizard redirects to the coach landing', async ({ page }) => {
    await page.goto('/coach/programs/new')
    await expect(page).toHaveURL(/\/pour-les-coachs/)
  })

  test('wizard uses library + multi-month calendar instead of week dropdowns', async ({
    page,
  }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    // Calendrier et date de début dépendent du jour : horloge figée pour la capture.
    await freezeClock(page)
    // Bibliothèque déterministe : sans les modèles éphémères « E2E delete … » que le test
    // de suppression crée en parallèle sur le même compte coach.
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      if (!route.request().postData()?.includes('ListMyWorkoutTemplates')) {
        await route.fallback()
        return
      }
      const response = await route.fetch()
      const body = (await response.json()) as { data?: { workout_templates?: Array<{ name: string }> } }
      if (body.data?.workout_templates) {
        body.data.workout_templates = body.data.workout_templates.filter(
          (template) => !template.name.startsWith('E2E delete'),
        )
      }
      await route.fulfill({ response, json: body })
    })
    await page.goto('/coach/programs/new')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { name: 'Nouveau programme' })).toBeVisible()
    await expect(page.getByLabel('Programmation multi-mois')).toBeVisible()
    // Le panneau du jour titre désormais la date sélectionnée (ex. « jeudi 17 décembre »).
    await expect(
      page.getByRole('heading', { level: 2, name: /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) \d{1,2} / }),
    ).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Chaque semaine', exact: true })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Client' })).toBeVisible()

    await openLibraryIfNarrow(page)
    await expect(page.getByRole('tab', { name: 'Toutes' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Catalogue RCoach' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Programme' })).toBeVisible()

    await expect(page.getByRole('button', { name: 'Créer' })).toBeVisible()
    if (isNarrow(page)) {
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog', { name: 'Bibliothèque' })).toHaveCount(0)
    }

    await expect(page.locator('select').filter({ hasText: 'Ajouter…' })).toHaveCount(0)
    await expect(page.getByText('Semaine 12')).toHaveCount(0)

    await expect(page.getByRole('button', { name: 'Publier le programme' })).toBeVisible()
    // Durée : état annoncé aux lecteurs d'écran (pas seulement un changement de style).
    await expect(page.getByRole('button', { name: '3 mois' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: '1 mois' })).toHaveAttribute('aria-pressed', 'false')

    await expect(page).toHaveScreenshot('coach-program-wizard.png', { fullPage: true })
  })

  test('menu modèle permet de supprimer depuis le builder', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    // Le modèle créé puis supprimé n'existe qu'en mémoire.
    const mutations = await mockCoachPortfolio(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs/new')
    await prepareStablePage(page)

    await openLibraryIfNarrow(page)
    await page.getByRole('button', { name: 'Créer' }).click()
    const nameDialog = page
      .getByRole('dialog')
      .filter({ has: page.getByRole('heading', { name: 'Créer un modèle' }) })
    await expect(nameDialog).toBeVisible()
    const name = `E2E delete ${Date.now()}`
    await nameDialog.getByLabel('Nom').fill(name)
    await nameDialog.getByRole('button', { name: /Ouvrir l.éditeur/ }).click()

    await expect(
      page.getByRole('heading', { name: 'Créateur de modèle' }),
    ).toBeVisible({ timeout: 30_000 })

    await page.getByRole('button', { name: 'Actions du modèle' }).click()
    await expect(page.getByRole('menuitem', { name: 'Supprimer le modèle' })).toBeVisible()

    await page.getByRole('menuitem', { name: 'Supprimer le modèle' }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm.getByRole('heading', { name: 'Supprimer ce modèle ?' })).toBeVisible()
    await confirm.getByRole('button', { name: 'Supprimer' }).click()

    await expect(page.getByRole('heading', { name: 'Créateur de modèle' })).toHaveCount(0)
    const templateWrites = () => mutations.filter((m) => /WorkoutTemplate/.test(m.name))
    await expect
      .poll(() => templateWrites().map((m) => m.name))
      .toEqual(['InsertWorkoutTemplate', 'SetWorkoutTemplateScope', 'DeleteWorkoutTemplate'])
    const writes = templateWrites()
    expect(writes[0]!.variables.object).toMatchObject({ name })
    expect(writes[1]!.variables.scope).toBe('coach')
    expect(writes[2]!.variables.id).toBe(writes[1]!.variables.id)
  })

  test('offre gratuite au plafond : « Créer » ouvre la limite au lieu d’une erreur brute', async ({
    page,
  }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    // Coach en offre gratuite avec 6 modèles perso : le trigger SQL refuserait la création.
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('GetMySubscription')) {
        await route.fulfill({ json: { data: { subscriptions: [] } } })
        return
      }
      if (body.includes('ReconcileMySubscription')) {
        await route.fulfill({ json: { data: { reconcile_my_subscription: [] } } })
        return
      }
      if (body.includes('ListMyWorkoutTemplates') && body.includes('"personal"')) {
        const now = new Date().toISOString()
        await route.fulfill({
          json: {
            data: {
              workout_templates: Array.from({ length: 6 }, (_, index) => ({
                id: `00000000-0000-4000-8000-00000000000${index}`,
                name: `Perso ${index + 1}`,
                folder_name: null,
                created_at: now,
                updated_at: now,
                default_rest_seconds: 90,
                share_token: null,
                session_mode: 'classic',
                emom_interval_seconds: null,
                emom_total_minutes: null,
                workout_template_exercises: [],
              })),
            },
          },
        })
        return
      }
      await route.fallback()
    })

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs/new')
    await prepareStablePage(page)

    await openLibraryIfNarrow(page)
    await page.getByRole('button', { name: 'Créer' }).click()

    const limitDialog = page
      .getByRole('dialog')
      .filter({ has: page.getByRole('heading', { name: 'Limite de modèles atteinte' }) })
    await expect(limitDialog).toBeVisible()
    await expect(limitDialog.getByRole('link', { name: 'Voir les abonnements' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Créer un modèle' })).toHaveCount(0)
    await expect(page.getByText('database query error')).toHaveCount(0)

    // Bouton « Fermer » du pied ; la croix de la modale s'annonce aussi « Fermer » (a11y FR).
    await limitDialog.getByRole('button', { name: 'Fermer' }).first().click()
    await expect(limitDialog).toHaveCount(0)
  })

  test('mobile : un panneau à la fois, un mois, Publier à portée de pouce', async ({
    page,
  }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs/new')
    await prepareStablePage(page)
    test.skip(!isNarrow(page), 'Vue mobile uniquement')

    // Bibliothèque hors écran : elle s’ouvre en panneau bas depuis le jour sélectionné.
    await expect(page.getByRole('tab', { name: 'Toutes' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /^Mois 1 sur \d+$/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mois suivant' })).toBeVisible()

    await page.getByRole('button', { name: 'Mois suivant' }).click()
    await expect(page.getByRole('heading', { name: /^Mois 2 sur \d+$/ })).toBeVisible()

    // CTA ancrée au-dessus de la nav, visible sans défiler jusqu’en bas.
    await expect(page.getByRole('button', { name: 'Publier le programme' })).toBeInViewport()

    // Aucun débordement horizontal.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)

    await openLibraryIfNarrow(page)
    await expect(page.getByRole('tab', { name: 'Toutes' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Glisser / })).toHaveCount(0)
  })

  test('plage de jours (Maj+clic) et récurrence bornée sur desktop', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')
    test.skip(isNarrow(page), 'Sélection de plage à la souris : desktop uniquement')
    // Date figée : le programme part d'aujourd'hui, les jours cliqués restent dans sa durée.
    await freezeClock(page, new Date('2026-12-01T10:00:00'))

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs/new')
    await prepareStablePage(page)

    // En-tête compact : le formulaire tient sur une seule bande.
    await expect(page.getByTestId('program-editor-header')).toBeVisible()
    // Bibliothèque collante avec son propre défilement.
    const library = page.getByTestId('program-library-column')
    await expect(library).toHaveCSS('position', 'sticky')
    await expect(library).toHaveCSS('overflow-y', 'auto')

    const day = (key: string) => page.locator(`[data-program-day="${key}"]`).first()
    await day('2026-12-10').click()
    await day('2026-12-14').click({ modifiers: ['Shift'] })
    await expect(page.getByTestId('program-range-summary')).toContainText('5 jours sélectionnés')
    await expect(page.getByRole('heading', { name: /^Du / })).toBeVisible()

    await page.getByRole('radio', { name: 'Chaque semaine', exact: true }).click()
    await expect(page.getByLabel('Début de la récurrence')).toBeVisible()
    await expect(page.getByLabel('Fin de la récurrence')).toBeVisible()
  })

  test('durée personnalisée hors bornes : message au lieu d’une durée invalide', async ({ page }) => {
    test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/programs/new')
    await prepareStablePage(page)

    await page.getByRole('button', { name: 'Personnalisée' }).click()
    await expect(page.getByRole('button', { name: 'Personnalisée' })).toHaveAttribute('aria-pressed', 'true')
    const weeks = page.getByLabel('Nombre de semaines')
    await expect(weeks).toHaveAttribute('inputmode', 'numeric')
    await weeks.fill('80')
    await expect(page.getByText('Entre 1 et 52 semaines : le programme durera 52 sem.')).toBeVisible()
    await weeks.fill('')
    await expect(page.getByText('Entre 1 et 52 semaines : le programme durera 4 sem.')).toBeVisible()
    await expect(page.getByText('NaN')).toHaveCount(0)
    await weeks.fill('10')
    await expect(page.getByText(/^Entre 1 et 52 semaines/)).toHaveCount(0)
  })
})
