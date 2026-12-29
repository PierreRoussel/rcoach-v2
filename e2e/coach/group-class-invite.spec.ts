import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { mockCoachPortfolio } from '../helpers/coach-portfolio'
import { coachSession, eveningIn, mockGroupClasses, sessionDetail, startedAgo } from '../helpers/group-classes'
import { saveInviteImage } from '../helpers/invite'

const account = readLocalCoachTestAccount()
const LONG_TITLE = 'Renforcement musculaire et mobilité articulaire pour débutants du mercredi soir'

test.use({ timezoneId: 'Europe/Paris', locale: 'fr-FR' })

test.describe('invitation créée par le coach', () => {
  test.skip(!account, 'Pas de compte coach')

  test('le lieu est affiché, un titre long reste dans l’image', async ({ page }, testInfo) => {
    const base = coachSession(1, eveningIn(3), { title: LONG_TITLE })
    await mockCoachPortfolio(page)
    await mockGroupClasses(page, { list_group_class_attendees: () => sessionDetail(base, []) })
    await loginWithLocalCoachAccount(page, account!)
    await page.goto(`/coach/classes/sessions/${base.id}`)
    await page.getByRole('button', { name: 'Créer une invitation' }).click()

    const dialog = page.getByRole('dialog')
    const story = dialog.getByTestId('invite-story')
    await expect(story).toContainText('Cours collectif')
    await expect(story).toContainText('Studio Rivage')
    await expectNoAxeViolations(page)
    for (const style of ['nuit', 'affiche', 'billet', 'photo']) {
      await dialog.getByTestId(`share-story-${style}`).click()
      await expect(story).toContainText(LONG_TITLE)
      const png = await saveInviteImage(page)
      await testInfo.attach(`invitation-longue-${style}`, { body: png, contentType: 'image/png' })
    }
  })

  test('plus d’invitation une fois le cours commencé', async ({ page }) => {
    const base = coachSession(1, startedAgo(10))
    await mockCoachPortfolio(page)
    await mockGroupClasses(page, { list_group_class_attendees: () => sessionDetail(base, []) })
    await loginWithLocalCoachAccount(page, account!)
    await page.goto(`/coach/classes/sessions/${base.id}`)
    await expect(page.getByRole('heading', { level: 1, name: base.title })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Créer une invitation' })).toHaveCount(0)
  })
})
