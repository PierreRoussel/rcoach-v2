import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { mockCoachPortfolio } from '../helpers/coach-portfolio'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const coachAccount = readLocalCoachTestAccount()

/**
 * Liste clients coach : invitation validée au clavier (Entrée), code d'invitation
 * copiable, et archivage depuis la liste soumis à confirmation (comme la fiche).
 */
test.describe('liste clients coach — UX', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('Entrée envoie l’invitation et le code se copie en un tap', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await mockCoachPortfolio(page)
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
    const mutations = await mockCoachPortfolio(page)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')

    const activeRow = page
      .getByTestId('coach-client-row')
      .filter({ has: page.getByTestId('coach-client-detail-link') })
      .first()
    await expect(activeRow).toBeVisible({ timeout: 30_000 })

    const name = (await activeRow.getByTestId('coach-client-detail-link').innerText()).trim()
    await activeRow.getByRole('button', { name: 'Archiver' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText(`Archiver ${name} ?`)
    await expect(dialog).toContainText('programme en cours sera clôturé')
    // On renonce : rien n'est archivé (ni mutation envoyée).
    await dialog.getByRole('button', { name: 'Retour' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(
      page.getByTestId('coach-client-row').filter({ hasText: name }).getByRole('button', { name: 'Archiver' }),
    ).toBeVisible()
    expect(mutations.filter((m) => m.name === 'UpdateCoachClientStatus')).toEqual([])
  })

  test('recherche dans la liste à partir de quelques clients', async ({ page }) => {
    // Liste simulée (7 invitations) : le compte de test n'a pas forcément assez de clients.
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      if (!route.request().postData()?.includes('ListMyCoachClients')) {
        await route.fallback()
        return
      }
      const now = new Date().toISOString()
      // La liste ne garde que les relations du coach connecté (sujet du JWT).
      const token = (route.request().headers().authorization ?? '').replace(/^Bearer /, '')
      const coachId = (
        JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8') || '{}') as {
          sub?: string
        }
      ).sub
      await route.fulfill({
        json: {
          data: {
            coach_clients: Array.from({ length: 7 }, (_, index) => ({
              id: `00000000-0000-4000-8000-0000000001${String(index).padStart(2, '0')}`,
              coach_id: coachId,
              athlete_id: null,
              invited_email: index === 3 ? 'lea.martin@exemple.fr' : `client${index}@exemple.fr`,
              status: 'pending',
              created_at: now,
              last_invited_at: now,
              invite_code: null,
              claimed_email: null,
              athlete: null,
            })),
          },
        },
      })
    })
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')

    const search = page.getByRole('searchbox', { name: 'Rechercher un client' })
    await expect(search).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('coach-client-row')).toHaveCount(7)
    await search.fill('LEA.MARTIN')
    await expect(page.getByTestId('coach-client-row')).toHaveCount(1)
    await expect(page.getByTestId('coach-client-row')).toContainText('lea.martin@exemple.fr')
    await search.fill('zzz-aucun-client-e2e')
    await expect(page.getByText('Aucun client ne correspond à « zzz-aucun-client-e2e ».')).toBeVisible()
    await expect(page.getByTestId('coach-client-row')).toHaveCount(0)
  })
})
