import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { blockGraphqlMutations } from '../helpers/graphql-guard'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'
import { writeActiveDraft } from '../helpers/workout-draft'

/**
 * Séance active, gestes de salle : pré-remplissage de la série suivante, ajustement
 * ±2,5 kg, repos visible hors de l'écran séance, annonce « Séance reprise » et
 * tiroir « Changer l'ordre ». Brouillon local uniquement, mutations interceptées :
 * aucune séance n'est enregistrée.
 */
const account = readLocalTestAccount()

type DraftSet = { weightKg: number | null; reps: number | null; done?: boolean }

function line(lineKey: string, suffix: string, name: string, sets: DraftSet[]) {
  return {
    lineKey,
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
  }
}

function draft(title: string, exercises: ReturnType<typeof line>[]) {
  return {
    id: 'current',
    title,
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    sessionMode: 'circuit',
    defaultRestSeconds: 90,
    activeStepIndex: 0,
    lastCompletedStep: null,
    sourceTemplateId: null,
    exercises,
  }
}

async function openWithDraft(page: Page, value: ReturnType<typeof draft>, path: string) {
  await blockGraphqlMutations(page)
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
  await writeActiveDraft(page, value)
  await page.goto(path)
  await prepareStablePage(page)
  await dismissAccountDialogs(page)
}

const EMPTY = { weightKg: null, reps: null }

test.describe('séance active : gestes rapides', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip séance active')

  test.afterEach(async ({ page }) => {
    await writeActiveDraft(page, null).catch(() => undefined)
  })

  test('série suivante pré-remplie, ±2,5 kg et repos hors de l’écran', async ({ page }) => {
    await openWithDraft(
      page,
      draft('E2E gestes rapides', [line('e2e-ux-01', '31', 'Développé couché', [EMPTY, EMPTY, EMPTY])]),
      '/app/workout/active',
    )

    await page.getByRole('textbox', { name: 'Charge (kg), série 1' }).fill('60')
    await page.getByRole('button', { name: 'Choisir le nombre de répétitions, série 1' }).click()
    await page.locator('[data-rep-value="8"]').click()
    await page.getByRole('button', { name: 'Valider la série 1 — Développé couché' }).click()

    // Série 2 pré-remplie avec 60 × 8.
    await expect(page.getByRole('textbox', { name: 'Charge (kg), série 2' })).toHaveValue('60')
    await expect(
      page.getByRole('button', { name: 'Choisir le nombre de répétitions, série 2' }),
    ).toHaveText('8')

    // Repos en cours : visible depuis un autre écran via le bouton « Reprendre ».
    await expect(page.getByRole('region', { name: 'Temps de repos' })).toBeVisible()
    await page.evaluate(() => {
      window.history.pushState({}, '', '/app/sessions')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await expect(page.getByTestId('active-workout-resume-detail')).toHaveText(/^Repos \d:\d\d$/)
    await page.getByTestId('active-workout-resume-fab').click()
    await expect(page).toHaveURL(/\/app\/workout\/active/)

    await page.getByRole('button', { name: 'Passer le repos' }).click()
    const quickAdjust = page.getByRole('group', { name: 'Ajustement rapide, série 2' })
    await quickAdjust.getByRole('button', { name: 'Ajouter 2,5 kg (charge), série 2' }).click()
    await expect(page.getByRole('textbox', { name: 'Charge (kg), série 2' })).toHaveValue('62.5')
    await quickAdjust.getByRole('button', { name: 'Retirer 1 rep (répétitions), série 2' }).click()
    await expect(
      page.getByRole('button', { name: 'Choisir le nombre de répétitions, série 2' }),
    ).toHaveText('7')
  })

  test('annonce « Séance reprise » après réouverture et retour à la séance', async ({ page }) => {
    await openWithDraft(
      page,
      draft('E2E reprise', [
        line('e2e-ux-02', '32', 'Squat', [{ weightKg: 80, reps: 5, done: true }, EMPTY, EMPTY]),
      ]),
      '/app/sessions',
    )

    const toast = page.locator('[data-sonner-toast]').filter({ hasText: 'Séance reprise' })
    await expect(toast).toBeVisible()
    await expect(toast).toContainText('1 série validée sur 3, rien n’est perdu.')
    await toast.getByRole('button', { name: 'Reprendre' }).click()
    await expect(page).toHaveURL(/\/app\/workout\/active/)
    await expect(page.getByRole('button', { name: 'Dévalider la série 1 — Squat' })).toBeVisible()
  })

  test('tiroir « Changer l’ordre » : Monter / Descendre', async ({ page }) => {
    await openWithDraft(
      page,
      draft('E2E ordre', [
        line('e2e-ux-03', '33', 'Développé couché', [EMPTY]),
        line('e2e-ux-04', '34', 'Rowing barre', [EMPTY]),
      ]),
      '/app/workout/active',
    )

    const headings = page.getByRole('heading', { level: 2 })
    await expect(headings.filter({ hasText: /Développé couché|Rowing barre/ })).toHaveText([
      'Développé couché',
      'Rowing barre',
    ])

    await page.getByRole('button', { name: 'Actions exercice' }).first().click()
    await page.getByRole('menuitem', { name: "Changer l'ordre" }).click()
    const drawer = page.getByRole('dialog', { name: 'Réorganiser les exercices' })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByRole('button', { name: 'Monter Développé couché' })).toBeDisabled()

    await drawer.getByRole('button', { name: 'Descendre Développé couché' }).click()
    await expect(drawer.getByText('Développé couché : position 2 sur 2')).toBeAttached()
    await expect(drawer.getByRole('button', { name: 'Descendre Développé couché' })).toBeDisabled()

    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(headings.filter({ hasText: /Développé couché|Rowing barre/ })).toHaveText([
      'Rowing barre',
      'Développé couché',
    ])
  })
})
