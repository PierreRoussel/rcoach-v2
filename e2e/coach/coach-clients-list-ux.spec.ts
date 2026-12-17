import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'

const coachAccount = readLocalCoachTestAccount()

/**
 * Liste clients coach : invitation validée au clavier (Entrée), code d'invitation
 * copiable, et archivage depuis la liste soumis à confirmation (comme la fiche).
 */
test.describe('liste clients coach — UX', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('Entrée envoie l’invitation et le code se copie en un tap', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    // Jamais de vrai email depuis l'e2e.
    await page.route(/\/v1\/coach-invite$/, (route) =>
      route.fulfill({ status: 200, json: { ok: true, sentAt: new Date().toISOString() } }),
    )

    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')

    const email = `e2e-enter-${Date.now()}@example.test`
    const input = page.getByLabel('Email')
    await expect(input).toHaveAttribute('enterkeyhint', 'send')
    await input.fill(email)
    await input.press('Enter')
    await expect(page.getByText(`Invitation envoyée à ${email}.`)).toBeVisible()
    await expect(input).toHaveValue('')

    const row = page.getByTestId('coach-client-row').filter({ hasText: email })
    await expect(row).toHaveCount(1)
    const copy = row.getByTestId('pending-invite-copy')
    await expect(copy).toHaveAccessibleName('Copier le code')
    await copy.click()
    await expect(copy).toHaveAccessibleName('Code copié')
    const clipboard = await page.evaluate(() => navigator.clipboard.readText())
    expect(clipboard).toMatch(/^[0-9A-Z]{5}-[0-9A-Z]{5}$/)

    // Nettoyage : l'invitation de test est annulée.
    await row.getByRole('button', { name: "Annuler l'invitation" }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: "Annuler l'invitation" }).click()
    await expect(row).toHaveCount(0)
  })

  test('archiver depuis la liste demande confirmation', async ({ page }) => {
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')

    const activeRow = page
      .getByTestId('coach-client-row')
      .filter({ has: page.getByTestId('coach-client-detail-link') })
      .first()
    await expect(page.getByTestId('coach-client-row').first().or(page.getByTestId('coach-clients-empty'))).toBeVisible({
      timeout: 30_000,
    })
    test.skip((await activeRow.count()) === 0, 'Aucun client actif sur le compte coach')

    const name = (await activeRow.getByTestId('coach-client-detail-link').innerText()).trim()
    await activeRow.getByRole('button', { name: 'Archiver' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText(`Archiver ${name} ?`)
    await expect(dialog).toContainText('programme en cours sera clôturé')
    // On renonce : rien n'est archivé (données du compte de test préservées).
    await dialog.getByRole('button', { name: 'Retour' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(
      page.getByTestId('coach-client-row').filter({ hasText: name }).getByRole('button', { name: 'Archiver' }),
    ).toBeVisible()
  })
})
