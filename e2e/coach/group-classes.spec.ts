import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { mockCoachPortfolio } from '../helpers/coach-portfolio'
import {
  CLASS_ID,
  TOKEN,
  coachClass,
  coachClasses,
  coachSession,
  eveningIn,
  mockGroupClasses,
  sessionDetail,
  startedAgo,
} from '../helpers/group-classes'
import type { PublishInput } from '../../src/lib/group-class/types'

const account = readLocalCoachTestAccount()

test.use({ timezoneId: 'Europe/Paris', locale: 'fr-FR' })

test.describe('cours collectifs du coach', () => {
  test.skip(!account, 'Pas de compte coach')

  test('publier une série chaque semaine et recevoir le lien à partager', async ({ page }) => {
    await mockCoachPortfolio(page)
    const calls = await mockGroupClasses(page, {
      publish_group_class: () => ({ class_id: CLASS_ID, share_token: TOKEN }),
      get_group_class: () => coachClass([coachSession(2, eveningIn(10)), coachSession(1, eveningIn(3))]),
    })
    await loginWithLocalCoachAccount(page, account!)
    await page.goto('/coach/classes')
    await expect(page.getByRole('heading', { name: 'Ouvrez votre premier cours' })).toBeVisible()
    await page.getByRole('link', { name: 'Nouveau cours' }).filter({ visible: true }).first().click()

    // Une erreur se lit avant tout envoi.
    await page.getByRole('button', { name: /^(Vérifier|Publier)/ }).filter({ visible: true }).click()
    await expect(page.locator('#class-title')).toHaveAttribute('aria-invalid', 'true')
    expect(calls.some((call) => call.name === 'publish_group_class')).toBe(false)

    await page.locator('#class-title').fill('Cardio chorégraphié')
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(eveningIn(3))
    await page.locator('#class-date').fill(day)
    await page.locator('#class-time').fill('19:00')
    await page.locator('#class-venue').fill('Studio Rivage')
    await page.getByRole('radio', { name: /semaine/i }).click()
    await expectNoAxeViolations(page)
    // Sur téléphone, les dates se relisent sur un écran à part ; sur ordinateur, elles sont à côté.
    const review = page.getByRole('button', { name: /^Vérifier les \d+ dates/ })
    if (await review.isVisible()) await review.click()
    await page.getByRole('button', { name: /^Publier \d+ séances/ }).filter({ visible: true }).click()

    await expect(page.getByRole('heading', { name: 'Votre cours est publié' })).toBeVisible()
    await expect(page.getByRole('textbox')).toHaveValue(new RegExp(`/cours/${TOKEN}`))
    await expect(page.getByRole('button', { name: 'Créer une invitation' })).toBeVisible()
    const input = calls.find((call) => call.name === 'publish_group_class')!.variables.p_input as PublishInput
    expect(input).toMatchObject({ title: 'Cardio chorégraphié', local_time: '19:00', time_zone: 'Europe/Paris' })
    expect(input.dates[0]).toBe(day)
    expect(input.dates.length).toBeGreaterThan(1)
  })

  test('séance : inscrits, changement annoncé, annulation avec motif', async ({ page }) => {
    const base = coachSession(1, eveningIn(3), { confirmed: 2, waitlisted: 1, capacity: 2 })
    await mockCoachPortfolio(page)
    const calls = await mockGroupClasses(page, {
      get_my_group_classes: () => coachClasses([base], 3),
      list_group_class_attendees: () =>
        sessionDetail(base, [{ name: 'Inès' }, { name: 'Karim' }, { name: 'Zoé', status: 'waitlisted' }]),
      get_group_class: () => coachClass([base]),
      update_group_class_sessions: () => ({ sessions: 1, people: 3 }),
    })
    await loginWithLocalCoachAccount(page, account!)
    await page.goto(`/coach/classes/sessions/${base.id}`)
    await expect(page.getByText('Inès')).toBeVisible()
    await expectNoAxeViolations(page)

    await page.getByRole('button', { name: 'Modifier', exact: true }).click()
    await page.locator('#edit-time').fill('19:30')
    await page.getByRole('dialog').getByRole('button', { name: /Continuer|Enregistrer/ }).click()
    await expect(page.getByRole('radiogroup', { name: 'Séances concernées' })).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: /Enregistrer|Modifier/ }).last().click()
    await expect
      .poll(() => calls.find((call) => call.name === 'update_group_class_sessions')?.variables)
      .toMatchObject({ p_scope: 'one', p_changes: { local_time: '19:30' }, p_cancel: false })

    await page.getByRole('button', { name: 'Annuler', exact: true }).click()
    await page.locator('#cancel-reason').fill('Salle indisponible')
    await page.getByRole('dialog').getByRole('button', { name: /^Annuler/ }).last().click()
    await expect
      .poll(() => calls.filter((call) => call.name === 'update_group_class_sessions').at(-1)?.variables)
      .toMatchObject({ p_cancel: true, p_changes: { reason: 'Salle indisponible' } })
  })

  test('faire l’appel, avec le QR code à afficher', async ({ page }) => {
    const base = coachSession(1, startedAgo(10), { confirmed: 2 })
    const detail = sessionDetail(base, [{ name: 'Inès' }, { name: 'Karim' }])
    await mockCoachPortfolio(page)
    const calls = await mockGroupClasses(page, {
      get_my_group_classes: () => coachClasses([base]),
      list_group_class_attendees: () => detail,
      set_group_class_attendance: ({ p_booking_ids, p_attendance }) => {
        for (const person of detail.attendees) {
          if ((p_booking_ids as string[]).includes(person.booking_id)) {
            person.attendance = p_attendance as 'present'
            person.attendance_source = 'coach'
          }
        }
        return { ok: true }
      },
    })
    await loginWithLocalCoachAccount(page, account!)
    await page.goto(`/coach/classes/sessions/${base.id}/attendance`)
    await page.getByRole('button', { name: 'Inès : présent' }).click()
    await expect(page.getByRole('button', { name: 'Inès : présent' })).toHaveAttribute('aria-pressed', 'true')
    await expect
      .poll(() => calls.find((call) => call.name === 'set_group_class_attendance')?.variables)
      .toMatchObject({ p_attendance: 'present', p_booking_ids: [detail.attendees[0].booking_id] })
    await expectNoAxeViolations(page)
  })

  test('appel : un geste refusé reste signalé, même suivi d’un autre', async ({ page }) => {
    const base = coachSession(1, startedAgo(10), { confirmed: 2 })
    const detail = sessionDetail(base, [{ name: 'Inès' }, { name: 'Karim' }])
    await mockCoachPortfolio(page)
    await mockGroupClasses(page, {
      list_group_class_attendees: () => detail,
      set_group_class_attendance: ({ p_booking_ids }) =>
        (p_booking_ids as string[]).includes(detail.attendees[0].booking_id) ? { error: 'closed' } : { ok: true },
    })
    await loginWithLocalCoachAccount(page, account!)
    await page.goto(`/coach/classes/sessions/${base.id}/attendance`)
    await page.getByRole('button', { name: 'Inès : présent' }).click()
    await page.getByRole('button', { name: 'Karim : présent' }).click()
    await expect(page.getByText('Non enregistré', { exact: true })).toHaveCount(1)
  })

  test('calendrier et fiche du cours tiennent à 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    const sessions = [coachSession(1, eveningIn(0)), coachSession(2, eveningIn(7), { confirmed: 20, waitlisted: 3 })]
    await mockCoachPortfolio(page)
    await mockGroupClasses(page, {
      get_my_group_classes: () => coachClasses(sessions),
      get_group_class: () => coachClass(sessions),
    })
    await loginWithLocalCoachAccount(page, account!)
    for (const path of ['/coach/classes', `/coach/classes/${CLASS_ID}`]) {
      await page.goto(path)
      await expect(page.getByText('Cardio chorégraphié').filter({ visible: true }).first()).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(0)
      await expectNoAxeViolations(page)
    }
  })
})
