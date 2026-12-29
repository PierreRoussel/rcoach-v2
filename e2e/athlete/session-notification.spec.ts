import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'
import { writeActiveDraft } from '../helpers/workout-draft'

/**
 * Notification de séance en cours : l'app tourne comme sur Android, avec un plugin natif simulé
 * (même contrat que `packages/capacitor-session-notification`). La vraie notification est testée
 * sur émulateur : `scripts/session-notification-emulator-check.mjs`.
 */
const account = readLocalTestAccount()
const EXERCISE_ID = '00000000-0000-4000-8000-0000000000a1'

type Fake = { plans: Array<Record<string, unknown>>; cleared: number; events: unknown[]; opened: boolean }

async function fakeAndroid(page: Page) {
  await page.addInitScript(() => {
    const fake = { plans: [], cleared: 0, events: JSON.parse(sessionStorage.getItem('fake-events') ?? '[]'), opened: false }
    const w = window as unknown as Record<string, unknown>
    w.__fake = fake
    const methods: Record<string, (options: Record<string, never>) => unknown> = {
      update: ({ planJson }) => {
        if (fake.events.length > 0) return { accepted: false }
        ;(fake.plans as unknown[]).push(JSON.parse(planJson))
        return { accepted: true }
      },
      drain: () => {
        const opened = fake.opened
        fake.opened = false
        return { eventsJson: JSON.stringify(fake.events), opened }
      },
      ack: ({ upTo }) => {
        fake.events = fake.events.filter((event: { id: number }) => event.id > upTo)
        sessionStorage.removeItem('fake-events')
      },
      clear: () => {
        fake.cleared += 1
      },
    }
    // Même entrée que le pont Android : en-têtes de plugins et `nativePromise`.
    w.CapacitorCustomPlatform = { name: 'android' }
    w.Capacitor = {
      PluginHeaders: [
        {
          name: 'SessionNotification',
          methods: [
            ...Object.keys(methods).map((name) => ({ name, rtype: 'promise' })),
            { name: 'addListener', rtype: 'callback' },
            { name: 'removeListener', rtype: 'callback' },
          ],
        },
      ],
      nativePromise: async (_plugin: string, method: string, options: Record<string, never>) =>
        methods[method]!(options ?? {}),
      nativeCallback: async () => 'listener',
    }
  })
}

const lastPlan = (page: Page) =>
  page.evaluate(() => (window as unknown as { __fake: Fake }).__fake.plans.at(-1) ?? null)

async function setVisibility(page: Page, state: 'hidden' | 'visible') {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)
}

test.describe('notification de séance en cours', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip notification de séance')
  test.use({ viewport: { width: 390, height: 844 } })

  test('suit la séance et rejoue les actions faites app en arrière-plan puis fermée', async ({ page }) => {
    test.setTimeout(120_000)
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    const startedAt = new Date(Date.now() - 10 * 60_000).toISOString()
    await writeActiveDraft(page, {
      id: 'current',
      title: 'E2E notification',
      startedAt,
      sessionMode: 'circuit',
      defaultRestSeconds: 300,
      activeStepIndex: 0,
      lastCompletedStep: null,
      sourceTemplateId: null,
      exercises: [
        {
          lineKey: 'e2e-notif-line',
          exerciseId: EXERCISE_ID,
          exerciseName: 'Squat',
          exerciseNameFr: 'Squat',
          muscleGroup: 'legs',
          equipment: 'barbell',
          trackingMode: 'weighted',
          defaultRestSeconds: 300,
          sets: [0, 1, 2].map((setIndex) => ({
            setIndex, setType: 'normal', weightKg: 80, reps: 8, restSeconds: 300, completedAt: null,
          })),
        },
      ],
    })

    await fakeAndroid(page)
    await page.goto('/app/workout/active')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)

    await expect.poll(() => lastPlan(page)).toMatchObject({
      sessionId: startedAt,
      phase: 'ready',
      steps: [
        { title: 'Squat', detail: 'Série 1/3 · 80 kg × 8', restSeconds: 300 },
        { detail: 'Série 2/3 · 80 kg × 8' },
        { detail: 'Série 3/3 · 80 kg × 8' },
      ],
    })

    // App quittée : série 1 validée il y a 40 s depuis la notification, puis retour.
    await setVisibility(page, 'hidden')
    await page.evaluate(({ sessionId, exerciseId }) => {
      const { __fake } = window as unknown as { __fake: Fake }
      __fake.events.push({
        id: 1, sessionId, type: 'complete', at: Date.now() - 40_000, exerciseIndex: 0, setIndex: 0, exerciseId,
      })
    }, { sessionId: startedAt, exerciseId: EXERCISE_ID })
    await setVisibility(page, 'visible')

    await expect(page.getByRole('button', { name: 'Dévalider la série 1' })).toBeVisible()
    // Le repos a commencé à l'appui (300 s − 40 s), pas au retour dans l'app.
    await expect(page.getByRole('region', { name: 'Temps de repos' }).getByText(/^2[45]\d\s*s$/)).toBeVisible()
    await expect.poll(() => lastPlan(page)).toMatchObject({ phase: 'rest', steps: [{ setIndex: 1 }, { setIndex: 2 }] })

    // App tuée : repos passé et série 2 validée depuis la notification, puis réouverture.
    await page.evaluate(({ sessionId, exerciseId }) => {
      const now = Date.now()
      sessionStorage.setItem('fake-events', JSON.stringify([
        { id: 2, sessionId, type: 'endRest', at: now - 20_000 },
        { id: 3, sessionId, type: 'complete', at: now - 10_000, exerciseIndex: 0, setIndex: 1, exerciseId },
      ]))
    }, { sessionId: startedAt, exerciseId: EXERCISE_ID })
    await page.reload()
    await prepareStablePage(page)
    await dismissAccountDialogs(page)
    await expect(page.getByRole('button', { name: 'Dévalider la série 2' })).toBeVisible()
    await expect.poll(() => lastPlan(page)).toMatchObject({ phase: 'rest', steps: [{ setIndex: 2 }] })

    // Ouverture depuis la notification alors que l'app était sur un autre écran.
    await page.goto('/app/sessions')
    await prepareStablePage(page)
    await dismissAccountDialogs(page)
    await setVisibility(page, 'hidden')
    await page.evaluate(() => {
      ;(window as unknown as { __fake: Fake }).__fake.opened = true
    })
    await setVisibility(page, 'visible')
    await expect(page).toHaveURL(/\/app\/workout\/active/)

    // Séance abandonnée : la notification est retirée.
    await page.getByRole('button', { name: 'Menu de la séance' }).click()
    await page.getByRole('menuitem', { name: 'Abandonner la séance' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: /Abandonner/ }).click()
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __fake: Fake }).__fake.cleared))
      .toBeGreaterThan(0)
  })
})
