import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { mockAthleteDay, writePrivateRecord } from '../helpers/private-data'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Forme du jour : la réponse reste sur l'appareil, la séance allégée est enregistrée avec
 * son marqueur, et rien ne change pour qui ne répond pas. Mutations interceptées.
 */
const account = readLocalTestAccount()

type SavedWorkout = {
  adjustment?: { data: { level: string } }
  workout_exercises: { data: Array<{ sets: { data: Array<{ weight_kg: number; reps: number }> } }> }
}

async function validateSet(page: Page) {
  await page.getByRole('button', { name: /^Valider la série \d+ — / }).first().click()
  if (await page.getByText('RPE de la séance').waitFor({ timeout: 1_500 }).then(() => true, () => false)) {
    await page.getByText('8', { exact: true }).click()
  }
}

async function finish(page: Page) {
  await page.getByRole('button', { name: 'Terminer la séance' }).first().click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Terminer' }).click()
}

test.describe('séance ajustée à la forme du jour', () => {
  test.skip(!account, 'Pas de compte de test')

  test('« Pas top » : séance allégée, changée en cours de route, enregistrée avec son marqueur', async ({ page }) => {
    const mutations = await mockAthleteDay(page)
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)

    const faces = page.getByRole('group', { name: 'Comment vous sentez-vous ?' })
    await faces.getByRole('button', { name: 'Pas top' }).click()
    const sheet = page.getByRole('dialog', { name: 'On ajuste ?' })
    await expect(sheet.getByRole('radio', { name: /Allégée/ })).toBeChecked()
    await expect(sheet.getByText('Squat 3 × 8 à 52,5 kg')).toBeVisible()
    await expect(sheet.getByText('Squat 2 × 8 à 47,5 kg')).toBeVisible()
    await expectNoAxeViolations(page, [], '[data-slot="drawer-content"]')
    await sheet.getByRole('button', { name: 'Démarrer en version allégée' }).click()

    await expect(page).toHaveURL(/\/app\/workout\/active/)
    await expect(page.getByText('Version allégée', { exact: true })).toBeVisible()
    await validateSet(page)

    // La version survit à une fermeture de l'app, et la série validée ne bouge plus.
    await page.reload()
    await page.getByRole('button', { name: 'Changer', exact: true }).click()
    const change = page.getByRole('dialog', { name: 'Changer pour la suite ?' })
    await expect(change.getByText('Votre série validée ne change pas.')).toBeVisible()
    await change.getByRole('radio', { name: /Comme prévu/ }).click()
    await change.getByRole('button', { name: 'Appliquer' }).click()
    await expect(page.getByText('Version allégée', { exact: true })).toBeHidden()
    await validateSet(page)
    await finish(page)

    await expect.poll(() => mutations.filter((mutation) => mutation.name === 'InsertWorkout').length).toBe(1)
    const saved = mutations.find((mutation) => mutation.name === 'InsertWorkout')!.variables.object as SavedWorkout
    expect(saved.adjustment).toEqual({ data: { level: 'light' } })
    expect(saved.workout_exercises.data[0]!.sets.data.map((set) => [set.weight_kg, set.reps])).toEqual([[52.5, 8], [60, 8]])
    expect(JSON.stringify(mutations)).not.toMatch(/feeling|"low"|Pas top/)
  })

  test('sans réponse, le démarrage reste identique et sans marqueur', async ({ page }) => {
    const mutations = await mockAthleteDay(page)
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    await page.getByRole('button', { name: 'Démarrer la séance' }).click()
    await expect(page).toHaveURL(/\/app\/workout\/active/)
    await expect(page.getByText(/^Version (allégée|douce)$/)).toHaveCount(0)
    await validateSet(page)
    await finish(page)
    await expect.poll(() => mutations.some((mutation) => mutation.name === 'InsertWorkout')).toBe(true)
    const saved = mutations.find((mutation) => mutation.name === 'InsertWorkout')!.variables.object as SavedWorkout
    expect(saved).not.toHaveProperty('adjustment')
    expect(saved.workout_exercises.data[0]!.sets.data[0]!.weight_kg).toBe(60)
  })

  test('charges indisponibles : on peut réessayer', async ({ page }) => {
    await mockAthleteDay(page)
    let broken = true
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      if (broken && route.request().postData()?.includes('query GetWorkoutTemplate(')) await route.abort('internetdisconnected')
      else await route.fallback()
    })
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    await page.getByRole('button', { name: 'Pas top' }).click()
    const sheet = page.getByRole('dialog', { name: 'On ajuste ?' })
    await expect(sheet.getByText('Charges indisponibles')).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Démarrer en version allégée' })).toBeDisabled()
    broken = false
    await sheet.getByRole('button', { name: 'Réessayer' }).click()
    await expect(sheet.getByText('Squat 3 × 8 à 52,5 kg')).toBeVisible()
    await expect(sheet.getByText('Charges indisponibles')).toBeHidden()
  })

  test('la question se masque, s’annule et se rallume dans le profil', async ({ page }) => {
    await mockAthleteDay(page)
    await loginWithLocalAccount(page, account!)
    await dismissAccountDialogs(page)
    const question = page.getByRole('heading', { name: 'Comment vous sentez-vous ?' })
    await page.getByRole('button', { name: 'Masquer', exact: true }).first().click()
    await expect(question).toBeHidden()
    await page.getByRole('button', { name: 'Annuler' }).click()
    await expect(question).toBeVisible()

    // Quatre séances déjà lancées sans répondre : la cinquième range la question.
    await writePrivateRecord(page, { feelingIgnored: 4 })
    await page.reload()
    await page.getByRole('button', { name: 'Démarrer la séance' }).click()
    await expect(page).toHaveURL(/\/app\/workout\/active/)
    await page.goto('/app/profile')
    const toggle = page.getByRole('switch', { name: 'Forme du jour' })
    await expect(toggle).not.toBeChecked()
    await toggle.click()
    await expect(toggle).toBeChecked()
  })
})
