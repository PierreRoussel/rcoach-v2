import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage } from '../helpers/stable'
import { writeActiveDraft } from '../helpers/workout-draft'

/**
 * Audit RS-P2-03 — séance active réelle (catalogue, brouillon Dexie, file hors ligne) :
 * démarrer, valider 2 séries, recharger, couper le réseau, terminer
 * (enregistrement différé), rétablir le réseau, vérifier que la file rejoue l'envoi.
 * Prérequis : compte de test dans .local/test-account.md (absent → skip).
 * Les mutations GraphQL sont interceptées : aucune séance n'est écrite sur le compte
 * de test (l'envoi `InsertWorkout` rejoué est capturé et vérifié).
 */
const account = readLocalTestAccount()

type CatalogExercise = { id: string; name: string; muscle_group?: string | null; equipment?: string | null }

/** Récupère un exercice réel du catalogue à partir des réponses GraphQL de la page Exercices. */
async function captureCatalogExercise(page: Page): Promise<CatalogExercise> {
  const found = page.waitForResponse(async (response) => {
    if (!/graphql/.test(response.url()) || response.request().method() !== 'POST') return false
    const body = (await response.json().catch(() => null)) as { data?: { exercises?: CatalogExercise[] } } | null
    return Boolean(body?.data?.exercises?.length)
  }, { timeout: 30_000 })
  await page.goto('/app/exercises')
  const response = await found
  const body = (await response.json()) as { data: { exercises: CatalogExercise[] } }
  // Exercice chargé (barre, haltères…) : un exercice au poids du corps peut se
  // valider par « maintien » et changer le libellé du bouton de validation.
  const loaded = body.data.exercises.find((e) =>
    ['barbell', 'dumbbell', 'machine', 'cable', 'kettlebell'].includes(e.equipment ?? ''),
  )
  return loaded ?? body.data.exercises[0]!
}

type InsertedWorkout = {
  title?: string
  workout_exercises?: { data?: Array<{ sets?: { data?: Array<{ completed_at?: string | null }> } }> }
}

/**
 * Mutations interceptées ; `InsertWorkout` est capturée et reçoit une réponse plausible.
 * Le routage Playwright passe avant l'émulation hors ligne : quand `offline()` est vrai,
 * la requête est coupée comme le ferait le réseau.
 */
async function captureWorkoutMutations(page: Page, offline: () => boolean): Promise<InsertedWorkout[]> {
  const inserted: InsertedWorkout[] = []
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    if (offline()) {
      await route.abort('internetdisconnected')
      return
    }
    const body = (route.request().postDataJSON() as { query?: string; variables?: { object?: InsertedWorkout } } | null) ?? {}
    const query = body.query ?? ''
    if (!/^\s*mutation\b/.test(query)) {
      await route.fallback()
      return
    }
    if (query.includes('InsertWorkout(')) {
      const object = body.variables?.object ?? {}
      inserted.push(object)
      await route.fulfill({
        json: {
          data: {
            insert_workouts_one: {
              id: `00000000-0000-4000-8000-${String(inserted.length).padStart(12, '0')}`,
              title: object.title ?? '',
              started_at: new Date().toISOString(),
              workout_exercises: [],
            },
          },
        },
      })
      return
    }
    await route.fulfill({ json: { data: {} } })
  })
  return inserted
}

async function expectBothSetsValidated(page: Page) {
  await expect(page.getByText('Terminé', { exact: true })).toBeVisible()
  const devalider2 = page.getByRole('button', { name: 'Dévalider la série 2' })
  if (!(await devalider2.isVisible())) {
    await page.getByRole('button', { name: 'Replier ou déplier les séries' }).first().click()
  }
  await expect(page.getByRole('button', { name: 'Dévalider la série 1' })).toBeVisible()
  await expect(devalider2).toBeVisible()
}

test.describe('séance active réelle (RS-P2-03)', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip séance active réelle')
  test.use({ viewport: { width: 390, height: 844 } })

  test('valider, recharger, terminer hors ligne puis synchroniser', async ({ page, context }) => {
    test.setTimeout(120_000)
    const title = `E2E séance active ${Date.now()}`
    let offline = false
    const inserted = await captureWorkoutMutations(page, () => offline)

    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    const exercise = await captureCatalogExercise(page)

    // Démarrer : brouillon minimal (le démarrage depuis un modèle est couvert ailleurs).
    await writeActiveDraft(page, {
      id: 'current',
      title,
      startedAt: new Date(Date.now() - 20 * 60_000).toISOString(),
      sessionMode: 'circuit',
      defaultRestSeconds: 60,
      activeStepIndex: 0,
      lastCompletedStep: null,
      sourceTemplateId: null,
      exercises: [
        {
          lineKey: 'e2e-active-line',
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          exerciseNameFr: exercise.name,
          muscleGroup: exercise.muscle_group ?? 'other',
          equipment: exercise.equipment ?? 'other',
          trackingMode: 'auto',
          defaultRestSeconds: 60,
          sets: [0, 1].map((setIndex) => ({
            setIndex,
            setType: 'normal',
            weightKg: 20,
            reps: 10,
            restSeconds: 60,
            completedAt: null,
          })),
        },
      ],
    })

    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    // Valider 2 séries.
    // Attendre chaque re-rendu : un 2e clic trop tôt retombe sur « Dévalider la série 1 ».
    for (let i = 1; i <= 2; i += 1) {
      await page.getByRole('button', { name: /^Valider la série \d+ — / }).first().click()
      // RPE activé sur le compte : la dernière série demande un RPE avant validation.
      const rpeSheet = page.getByText('RPE de la séance')
      if (await rpeSheet.waitFor({ timeout: 2_000 }).then(() => true, () => false)) {
        await page.getByText('8', { exact: true }).click()
      }
      if (i < 2) {
        await expect(page.getByRole('button', { name: `Dévalider la série ${i}` })).toBeVisible()
      }
    }
    // Exercice terminé : la carte se replie avec le badge « Terminé » ; on la déplie.
    await expectBothSetsValidated(page)

    // Recharger : le brouillon Dexie restaure les séries validées.
    await page.reload()
    await prepareStablePage(page)
    await dismissAccountDialogs(page)
    await expectBothSetsValidated(page)

    // Couper le réseau puis terminer : enregistrement mis en file.
    offline = true
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Terminer la séance' }).first().click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText('2 séries')
    await dialog.getByRole('button', { name: 'Terminer' }).click()

    // Une ou deux célébrations passent avant le récap, selon le jour (« Semaine lancée ! »,
    // « Plan respecté ! » si le compte a une séance prévue aujourd'hui).
    await page.addLocatorHandler(
      page.getByRole('dialog').getByRole('button', { name: 'Continuer' }),
      (button) => button.click(),
      // La seconde célébration réaffiche le même bouton : ne pas attendre qu'il disparaisse.
      { noWaitAfter: true },
    )

    // Mise en file confirmée par le récap avant de rétablir le réseau : sans cette
    // attente, la navigation suivante pouvait interrompre l'enregistrement local
    // (séance jamais rejouée sous charge).
    await expect(page.getByTestId('recap-pending-sync')).toBeVisible({ timeout: 30_000 })
    expect(inserted).toEqual([])

    // Rétablir : la file de synchronisation rejoue l'envoi, avec les 2 séries validées.
    offline = false
    await context.setOffline(false)
    await page.goto('/app/sessions?tab=history')
    await expect.poll(() => inserted.map((workout) => workout.title), { timeout: 45_000 }).toContain(title)
    const sent = inserted.find((workout) => workout.title === title)!
    const sets = sent.workout_exercises?.data?.flatMap((line) => line.sets?.data ?? []) ?? []
    expect(sets).toHaveLength(2)
    expect(sets.every((set) => Boolean(set.completed_at))).toBe(true)
  })
})
