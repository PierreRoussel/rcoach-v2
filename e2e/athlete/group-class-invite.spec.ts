import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { TOKEN, booking, bookings, eveningIn, mockGroupClasses, session } from '../helpers/group-classes'
import { saveInviteImage } from '../helpers/invite'

const account = readLocalTestAccount()

test.use({ timezoneId: 'Europe/Paris', locale: 'fr-FR', permissions: ['clipboard-read', 'clipboard-write'] })

test.describe('inviter à un cours réservé et l’ajouter à son agenda', () => {
  test.skip(!account, 'Pas de compte de test')

  test('quatre styles, lieu masqué au départ, image et lien vers la date', async ({ page }, testInfo) => {
    const first = session(1, eveningIn(3))
    await mockGroupClasses(page, { get_my_group_class_bookings: () => bookings([booking(first)]) })
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/cours/${first.id}`)
    await page.getByRole('button', { name: 'Inviter des amis' }).click()

    const dialog = page.getByRole('dialog')
    const story = dialog.getByTestId('invite-story')
    await expect(story).toContainText('Cardio chorégraphié')
    await expect(story).toContainText('avec Léa')
    await expect(story).not.toContainText('12 €')
    await expect(story).not.toContainText('Studio Rivage')
    await expectNoAxeViolations(page)
    await dialog.getByRole('switch', { name: 'Afficher le lieu' }).click()
    await expect(story).toContainText('Studio Rivage')

    const images: Buffer[] = []
    for (const style of ['nuit', 'affiche', 'billet', 'photo']) {
      await dialog.getByTestId(`share-story-${style}`).click()
      const png = await saveInviteImage(page)
      await testInfo.attach(`invitation-${style}`, { body: png, contentType: 'image/png' })
      images.push(png)
    }
    expect(new Set(images.map((png) => png.toString('base64'))).size).toBe(4)

    // Sa propre photo remplace celle du catalogue.
    const catalogue = await story.locator('img.rcp-photo').getAttribute('src')
    await dialog.getByTestId('invite-photo-input').setInputFiles('public/pwa-512.png')
    await expect(story.locator('img.rcp-photo')).toHaveAttribute('src', /^data:image\/png/)
    expect((await saveInviteImage(page)).equals(images[3])).toBe(false)
    await dialog.getByRole('button', { name: 'Cardio', exact: true }).click()
    await expect(story.locator('img.rcp-photo')).toHaveAttribute('src', catalogue!)

    await dialog.getByRole('button', { name: 'Copier le lien' }).click()
    await expect(dialog.getByRole('button', { name: 'Lien copié' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      new RegExp(`/cours/${TOKEN}\\?seance=${first.id}$`),
    )
  })

  test('agenda : Google, Outlook ou fichier, avec la bonne heure', async ({ page }) => {
    const first = session(1, eveningIn(3))
    await mockGroupClasses(page, { get_my_group_class_bookings: () => bookings([booking(first)]) })
    await loginWithLocalAccount(page, account!)
    await page.goto(`/app/cours/${first.id}`)
    await page.getByRole('button', { name: 'Ajouter à mon agenda' }).click()

    const dialog = page.getByRole('dialog')
    const google = new URL((await dialog.getByRole('link', { name: /Google Agenda/ }).getAttribute('href'))!)
    const start = first.starts_at.replace(/[-:]|\.\d{3}/g, '')
    expect(google.searchParams.get('dates')).toContain(`${start}/`)
    expect(google.searchParams.get('text')).toBe('Cardio chorégraphié')
    await expect(dialog.getByRole('link', { name: /Outlook/ })).toHaveAttribute('href', /outlook\.live\.com/)
    await expectNoAxeViolations(page)

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Apple ou autre agenda' }).click(),
    ])
    expect(download.suggestedFilename()).toBe('cours-rcoach.ics')
    await expect(dialog).toBeHidden()
  })

  test('pas d’invitation en liste d’attente ni pour un cours annulé', async ({ page }) => {
    const waiting = session(1, eveningIn(3))
    const dead = session(2, eveningIn(4), { status: 'cancelled' })
    await mockGroupClasses(page, {
      get_my_group_class_bookings: () =>
        bookings([
          booking(waiting, { my_status: 'waitlisted', position: 1 }),
          booking(dead, { my_status: 'cancelled_by_coach' }),
        ]),
    })
    await loginWithLocalAccount(page, account!)
    for (const item of [waiting, dead]) {
      await page.goto(`/app/cours/${item.id}`)
      await expect(page.getByRole('heading', { name: 'Cardio chorégraphié' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Inviter des amis' })).toHaveCount(0)
    }
  })
})
