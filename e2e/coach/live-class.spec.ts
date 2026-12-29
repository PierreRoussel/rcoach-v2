import { expect, type Page } from '@playwright/test'

import { expectNoAxeViolations } from '../helpers/axe'
import { expectPlaying, liveTest } from '../helpers/live-cast'
import { COACH, LIVE_ID } from '../helpers/live-room'

const test = liveTest()
const PATH = `/live/${LIVE_ID}`

async function startClass(coach: Page) {
  await coach.goto(PATH)
  await expect(coach.getByText('Personne ne vous voit encore')).toBeVisible()
  await coach.getByRole('button', { name: 'Allumer caméra et micro' }).click()
  await expectPlaying(coach, 'Aperçu de votre caméra')
  await coach.getByRole('button', { name: 'Démarrer le cours' }).click()
  await expect(coach.getByRole('toolbar', { name: 'Commandes du live' })).toBeVisible()
}

async function enter(page: Page) {
  await page.getByRole('checkbox', { name: 'J’accepte ces règles' }).click()
  await page.getByRole('button', { name: 'Entrer dans le cours' }).click()
}

const people = (coach: Page) => coach.getByRole('region', { name: 'Participants' })
const controls = (coach: Page) => coach.getByRole('toolbar', { name: 'Commandes du live' })

test.describe('cours en direct', () => {
  test.setTimeout(150_000)

  test('le coach voit tout le monde, chacun ne voit que le coach, l’invité entre sans compte', async ({ cast }) => {
    const { coach, person, guest, server } = cast
    await startClass(coach)

    await person.goto(PATH)
    await person.getByRole('button', { name: 'Allumer ma caméra' }).click()
    await expectPlaying(person, 'Aperçu de ma caméra')
    await expectNoAxeViolations(person)
    await enter(person)
    await expectPlaying(person, 'Léa, en direct')
    await expect(person.getByText('Seul ton coach te voit')).toBeVisible()
    await expectPlaying(coach, 'Karim')

    // Sans compte : un prénom, puis l'accord du coach.
    await guest.goto(PATH)
    await guest.getByLabel('Ton prénom').fill('Marc')
    await expectNoAxeViolations(guest)
    await guest.getByRole('button', { name: 'Demander à entrer' }).click()
    await expect(coach.getByText('Marc demande à entrer')).toBeVisible({ timeout: 15_000 })
    await coach.getByRole('button', { name: 'Faire entrer' }).click()
    await expect(guest.getByRole('checkbox', { name: 'J’accepte ces règles' })).toBeVisible({ timeout: 15_000 })
    await guest.getByRole('button', { name: 'Allumer ma caméra' }).click()
    await enter(guest)
    await expectPlaying(guest, 'Léa, en direct')
    await expectPlaying(coach, 'Marc')
    await expect(people(coach).getByText('Invité')).toBeVisible()
    await expectNoAxeViolations(coach)

    // Entre eux, ils ne se voient pas : aucune autre image, aucun nom, aucune piste demandée.
    for (const page of [person, guest]) {
      await expect(page.locator('video')).toHaveCount(2)
      await expect(page.locator('audio')).toHaveCount(1)
    }
    await expect(person.getByText('Marc')).toHaveCount(0)
    await expect(guest.getByText('Karim')).toHaveCount(0)
    const coachTracks = new Set(server.subscriptions.filter((item) => item.user !== COACH).flatMap((item) => item.tracks.map((track) => track.connection_id)))
    expect(coachTracks.size).toBe(1)
  })

  test('main levée, micro, étape suivante, retrait, puis fin pour tout le monde', async ({ cast }) => {
    const { coach, person, guest } = cast
    await startClass(coach)
    await person.goto(PATH)
    await enter(person)
    await expectPlaying(person, 'Léa, en direct')

    // Le même chrono chez le coach et chez le participant.
    await expect(person.getByText('Pas chassés').first()).toBeVisible()
    await coach.getByRole('button', { name: 'Suivant' }).click()
    await expect(coach.getByText('Squats').first()).toBeVisible()
    await expect(person.getByText('Squats').first()).toBeVisible({ timeout: 10_000 })

    await person.mouse.click(195, 300)
    await person.getByRole('button', { name: 'Lever la main' }).click()
    await expect(people(coach).getByText('Main levée')).toBeVisible({ timeout: 10_000 })
    await coach.getByRole('button', { name: 'Actions pour Karim' }).click()
    await coach.getByRole('button', { name: 'Ouvrir son micro' }).click()
    await expect(person.getByText('Ton micro est ouvert.')).toBeVisible({ timeout: 15_000 })
    await expect(coach.locator('audio')).toHaveCount(1, { timeout: 15_000 })

    // Retirer : la personne sort aussitôt, avec un message, et ne peut pas revenir.
    await guest.goto(PATH)
    await guest.getByLabel('Ton prénom').fill('Marc')
    await guest.getByRole('button', { name: 'Demander à entrer' }).click()
    await coach.getByRole('button', { name: 'Faire entrer' }).click({ timeout: 15_000 })
    await enter(guest)
    await expectPlaying(guest, 'Léa, en direct')
    await coach.getByRole('button', { name: 'Actions pour Marc' }).click()
    await coach.getByRole('button', { name: 'Retirer du cours' }).click()
    await expect(coach.getByRole('checkbox', { name: /Bloquer/ })).toHaveCount(0)
    await coach.getByRole('button', { name: 'Retirer du cours' }).click()
    await expect(guest.getByRole('heading', { name: 'Tu ne peux pas suivre ce cours' })).toBeVisible({ timeout: 10_000 })
    await expect(guest.locator('video')).toHaveCount(0)

    await controls(coach).getByRole('button', { name: 'Terminer' }).click()
    await coach.getByRole('button', { name: 'Terminer le cours' }).click()
    await expect(coach.getByText('Cours terminé')).toBeVisible()
    await expect(person.getByRole('heading', { name: 'Bravo Karim' })).toBeVisible({ timeout: 10_000 })
    await expect(person.locator('video')).toHaveCount(0)
  })

  test('ouvrir le cours sur un autre appareil remplace le premier', async ({ cast }) => {
    const { coach, person, guest: tablet, server } = cast
    await startClass(coach)
    await person.goto(PATH)
    await enter(person)
    await expectPlaying(person, 'Léa, en direct')
    await tablet.unrouteAll()
    await server.attach(tablet, 'karim')
    await tablet.goto(PATH)
    await tablet.getByRole('button', { name: 'Entrer dans le cours' }).click()
    await expectPlaying(tablet, 'Léa, en direct')
    await expect(person.getByText(/autre appareil/)).toBeVisible({ timeout: 10_000 })
    await expect(person.locator('video')).toHaveCount(0)
  })
})
