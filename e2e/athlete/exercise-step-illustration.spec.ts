import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const inclinePress = {
  id: 'incline-db-1',
  name: 'Incline Chest Press DB (Dumbbell)',
  name_fr: 'Développé incliné (Haltères)',
  muscle_group: 'chest',
  secondary_muscle_groups: ['shoulders', 'triceps'],
  equipment: 'dumbbell',
  equipment_options: ['dumbbell'],
  is_public: true,
  tracking_mode: 'auto',
  created_by: null,
  forked_from_id: null,
  fork_status: null,
}

const backSquat = {
  ...inclinePress,
  id: 'squat-bb-1',
  name: 'Squat (Barbell)',
  name_fr: 'Squat (Barre)',
  muscle_group: 'legs',
  secondary_muscle_groups: ['glutes'],
  equipment: 'barbell',
  equipment_options: ['barbell'],
}

test.describe('fiche exercice : illustration en étapes', () => {
  test.skip(!account, 'Pas de compte e2e')

  test('le développé incliné affiche ses 2 étapes thémées', async ({ page }) => {
    await page.route(/\/v1(\/graphql)?$/, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('ListAllExercises')) {
        await route.fulfill({ json: { data: { exercises: [inclinePress] } } })
        return
      }
      await route.continue()
    })

    await loginWithLocalAccount(page, account!)
    // Parcours réel : éditeur de modèle → « Ajouter un exercice » → fiche exercice (sans enregistrer).
    await page.goto('/app/sessions')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)
    await page.getByRole('link', { name: 'Modifier', exact: true }).first().click()
    await page.waitForURL(/\/app\/sessions\/[0-9a-f-]+/)
    await page.getByRole('button', { name: 'Ajouter un exercice' }).first().click()
    await page.waitForURL(/\/app\/workout\/add-exercise/)

    await page.getByRole('button', { name: /^Développé incliné/ }).first().click()
    const equipment = page.getByRole('button', { name: 'Haltères', exact: true })
    if (await equipment.isVisible().catch(() => false)) await equipment.click()

    const figure = page.getByRole('figure', { name: /Illustration Développé incliné/ })
    await expect(figure).toBeVisible()
    await expect(figure.getByRole('img', { name: /position haute/ })).toBeVisible()
    await expect(figure.getByRole('img', { name: /position basse/ })).toBeVisible()

    // Couleur du muscle ciblé = accent du thème (aucune couleur figée dans le SVG).
    const [muscleFill, accentFill] = await figure.evaluate((el) => {
      const muscle = el.querySelector('[style*="--ex-muscle"]') as SVGElement
      const probe = document.createElement('span')
      probe.style.color = 'var(--accent-fill)'
      el.appendChild(probe)
      const accent = getComputedStyle(probe).color
      probe.remove()
      return [getComputedStyle(muscle).fill, accent]
    })
    expect(muscleFill).toBe(accentFill)

    await expect(figure).toHaveScreenshot('incline-press-steps.png')

    // Thème sombre : mêmes SVG, recolorisés par les tokens.
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    await expect(figure).toHaveScreenshot('incline-press-steps-dark.png')
  })

  test('le squat barre affiche 2 étapes générées par le modèle articulé', async ({ page }) => {
    await page.route(/\/v1(\/graphql)?$/, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('ListAllExercises')) {
        await route.fulfill({ json: { data: { exercises: [backSquat] } } })
        return
      }
      await route.continue()
    })

    await loginWithLocalAccount(page, account!)
    await page.goto('/app/sessions')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)
    await page.getByRole('link', { name: 'Modifier', exact: true }).first().click()
    await page.waitForURL(/\/app\/sessions\/[0-9a-f-]+/)
    await page.getByRole('button', { name: 'Ajouter un exercice' }).first().click()
    await page.waitForURL(/\/app\/workout\/add-exercise/)

    await page.getByRole('button', { name: /^Squat/ }).first().click()
    const equipment = page.getByRole('button', { name: 'Barre', exact: true })
    if (await equipment.isVisible().catch(() => false)) await equipment.click()

    const figure = page.getByRole('figure', { name: /Illustration Squat/ })
    await expect(figure).toBeVisible()
    await expect(figure.getByRole('img', { name: /position haute/ })).toBeVisible()
    await expect(figure.getByRole('img', { name: /position basse/ })).toBeVisible()

    const steps = await figure.evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--accent-fill)'
      el.appendChild(probe)
      const accent = getComputedStyle(probe).color
      probe.remove()
      return [...el.querySelectorAll('svg')].map((svg) => ({
        viewBox: svg.getAttribute('viewBox'),
        width: svg.getBoundingClientRect().width,
        muscles: [...svg.querySelectorAll('[style*="--ex-muscle"]')].map(
          (m) => getComputedStyle(m).fill === accent,
        ),
      }))
    })
    expect(steps).toHaveLength(2)
    // Même cadre aux deux étapes : la figure ne saute pas entre haut et bas.
    expect(steps[0].viewBox).toBe(steps[1].viewBox)
    for (const step of steps) {
      expect(step.width).toBeGreaterThan(50)
      // Quadriceps (2 jambes) + fessiers, à la couleur d'accent du thème.
      expect(step.muscles).toEqual([true, true, true])
    }
  })
})
