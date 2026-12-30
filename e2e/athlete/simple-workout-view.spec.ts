import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { blockGraphqlMutations } from '../helpers/graphql-guard'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'
import { writeActiveDraft } from '../helpers/workout-draft'

/**
 * Vue simplifiée : même séance que la vue complète. Brouillon local uniquement,
 * mutations interceptées : aucune séance n'est enregistrée.
 */
const account = readLocalTestAccount()

type DraftSet = { weightKg: number | null; reps: number | null; done?: boolean }

function line(suffix: string, name: string, sets: DraftSet[], extra: Record<string, unknown> = {}) {
  return {
    lineKey: `e2e-simple-${suffix}`,
    exerciseId: `00000000-0000-4000-8000-0000000000${suffix}`,
    exerciseName: name,
    exerciseNameFr: name,
    muscleGroup: 'chest',
    equipment: 'barbell',
    trackingMode: 'weighted',
    defaultRestSeconds: 90,
    sets: sets.map((set, setIndex) => ({
      setIndex,
      setType: 'normal',
      weightKg: set.weightKg,
      reps: set.reps,
      restSeconds: 90,
      completedAt: set.done ? new Date(Date.now() - 60_000).toISOString() : null,
    })),
    ...extra,
  }
}

async function openSession(page: Page, exercises: ReturnType<typeof line>[], extra: Record<string, unknown> = {}) {
  await page.addInitScript(() => {
    const spoken: string[] = []
    Object.assign(window, { __spoken: spoken })
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel: () => undefined, getVoices: () => [], speak: (utterance: { text: string }) => spoken.push(utterance.text) },
    })
  })
  await blockGraphqlMutations(page)
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
  await writeActiveDraft(page, {
    id: 'current',
    title: 'E2E vue simplifiée',
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    sessionMode: 'circuit',
    defaultRestSeconds: 90,
    activeStepIndex: 0,
    lastCompletedStep: null,
    sourceTemplateId: null,
    exercises,
    ...extra,
  })
  await page.goto('/app/workout/active')
  await prepareStablePage(page)
  await dismissAccountDialogs(page)
}

async function pick(page: Page, role: 'menuitem' | 'menuitemradio' | 'menuitemcheckbox', name: string) {
  await page.getByRole('button', { name: 'Menu de la séance' }).click()
  await page.getByRole(role, { name }).click()
}

const spoken = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken)

const savedSets = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown[]>((resolve) => {
        const open = indexedDB.open('rcoach-v2')
        open.onsuccess = () => {
          const get = open.result.transaction('activeDraft').objectStore('activeDraft').get('current')
          get.onsuccess = () => {
            open.result.close()
            resolve(get.result.exercises[0].sets.map((set: Record<string, unknown>) => [Boolean(set.completedAt), set.weightKg, set.reps, set.rpe ?? null]))
          }
        }
      }),
  )

test.describe('séance active : vue simplifiée', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip séance active')

  test.afterEach(async ({ page }) => {
    await writeActiveDraft(page, null).catch(() => undefined)
  })

  test('une série validée avec son ressenti se retrouve dans la vue complète, repos compris', async ({ page }) => {
    await openSession(page, [
      line('41', 'Développé couché', [{ weightKg: 60, reps: 10, done: true }, { weightKg: 60, reps: 8 }]),
      line('42', 'Tirage vertical', [{ weightKg: 45, reps: 12 }]),
    ])
    await pick(page, 'menuitemradio', 'Vue simplifiée')

    await expect(page.getByRole('heading', { level: 1, name: 'Développé couché' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Série 2 sur 2' })).toContainText('60')
    await expect(page.getByRole('textbox')).toHaveCount(0)
    await page.getByRole('button', { name: /^Dur : / }).click()

    await expect(page.getByRole('region', { name: 'Temps de repos' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Tirage vertical' })).toBeVisible()
    await expect.poll(() => savedSets(page)).toEqual([[true, 60, 10, null], [true, 60, 8, 8]])

    await pick(page, 'menuitemradio', 'Vue complète')
    await expect(page.getByRole('region', { name: 'Temps de repos' })).toBeVisible()
    await expect(page.getByText('2/3')).toBeVisible()

    // Le choix de vue est gardé.
    await pick(page, 'menuitemradio', 'Vue simplifiée')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Tirage vertical' })).toBeVisible()
  })

  test('un chiffre non prévu est demandé, et la voix annonce la série', async ({ page }) => {
    await openSession(page, [line('43', 'Développé couché', [{ weightKg: null, reps: 10 }, { weightKg: null, reps: 10 }])])
    await pick(page, 'menuitemradio', 'Vue simplifiée')
    await page.getByRole('button', { name: 'Valider la série', exact: true }).click()
    await page.getByRole('textbox', { name: 'Quelle charge ?' }).fill('62,5')
    await page.getByRole('dialog').getByRole('button', { name: 'Valider la série' }).click()
    await expect.poll(() => savedSets(page)).toEqual([[true, 62.5, 10, null], [false, 62.5, 10, null]])

    expect(await spoken(page)).toEqual([])
    await pick(page, 'menuitemcheckbox', 'Annonces vocales')
    await page.waitForTimeout(800)
    expect(await spoken(page), 'muette pendant le repos').toEqual([])
    await page.getByRole('button', { name: 'Passer le repos' }).click()
    await expect.poll(() => spoken(page)).toEqual(['Maintenant, Développé couché, 62,5 kilos pour 10 répétitions !'])
  })

  test('chaque exercice montre son image : échauffement dessiné, photo perso, copie renommée', async ({ page }) => {
    const photoId = '00000000-0000-4000-8000-00000000f070'
    const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    await page.route(`**/files/${photoId}`, (route) => route.fulfill({ contentType: 'image/png', body: pixel }))
    await openSession(page, [
      line('44', 'Warm Up', [{ weightKg: null, reps: 1 }], { equipment: 'bodyweight', muscleGroup: 'full_body' }),
      line('45', 'Mon exercice maison', [{ weightKg: 20, reps: 10 }]),
      // Copie enregistrée sous son nom français : le dessin vient du catalogue.
      line('46', 'Développé couché', [{ weightKg: 60, reps: 10 }]),
    ])
    await page.route(/\/v1(\/graphql)?$/, async (route) => {
      const body = route.request().postDataJSON() as { query?: string; variables?: { id?: string } }
      if (!body?.query?.includes('GetExerciseContent') || !body.variables?.id?.endsWith('45')) return route.fallback()
      return route.fulfill({
        json: { data: { exercises_by_pk: { id: body.variables.id, name: 'Mon exercice maison', name_fr: null, muscle_group: 'chest', secondary_muscle_groups: [], equipment: 'barbell', tracking_mode: 'weighted', description_fr: null, coaching_cues: null, demo_file_id: null, demo_poster_file_id: photoId, content_status: 'partial', content_source: null } } },
      })
    })
    await page.reload()
    await pick(page, 'menuitemradio', 'Vue simplifiée')
    const stage = page.locator('.simple-stage').first()

    await expect(stage.getByRole('img', { name: 'Illustration Warm Up' }).locator('svg').first()).toBeAttached()
    await expect(stage.locator('.simple-body-map')).toHaveCount(0)

    await pick(page, 'menuitem', 'Tous les exercices')
    await expect(page.getByRole('dialog').locator('li img')).toHaveCount(1)
    await expect(page.getByRole('dialog').locator('li svg')).toHaveCount(2)
    await page.getByRole('dialog').getByRole('button', { name: /Mon exercice maison/ }).click()
    await expect(stage.locator(`img[src$="${photoId}"]`)).toBeVisible()

    await pick(page, 'menuitem', 'Tous les exercices')
    await page.getByRole('dialog').getByRole('button', { name: /Développé couché/ }).click()
    await expect(stage.getByRole('img', { name: 'Illustration Développé couché' }).locator('svg').first()).toBeAttached()
  })

  test('un EMOM sans exercice renvoie vers la vue complète', async ({ page }) => {
    await openSession(page, [], {
      sessionMode: 'emom',
      emom: {
        intervalSeconds: 60,
        totalMinutes: 12,
        startedAtMs: Date.now() - 20_000,
        phase: 'minute',
        countdownSecondsLeft: null,
        currentMinuteIndex: 0,
        secondsLeftInMinute: 40,
        emomEndsAt: Date.now() + 40_000,
        minuteLogs: {},
      },
    })
    await pick(page, 'menuitemradio', 'Vue simplifiée')
    await expect(page.getByRole('heading', { name: 'Aucun exercice' })).toBeVisible()
    await page.getByRole('button', { name: 'Ouvrir la vue complète' }).click()
    await expect(page.getByRole('button', { name: /Ajouter un exercice/ }).first()).toBeVisible()
  })
})
