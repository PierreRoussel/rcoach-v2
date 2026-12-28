import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { mockCoachPortfolio } from '../helpers/coach-portfolio'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const account = readLocalCoachTestAccount()

test.describe('message du coach à ses athlètes', () => {
  test.skip(!account, 'Pas de compte coach local — skip messages coach')

  test('le coach publie un message depuis le fil d’actualité', async ({ page }) => {
    const sent: string[] = []
    // Sans client actif, le tableau de bord n'affiche pas le message (premier lancement).
    await mockCoachPortfolio(page)
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      const body = route.request().postDataJSON() as {
        query?: string
        variables?: { body?: string }
      } | null
      const query = body?.query ?? ''
      if (query.includes('InsertCoachPost')) {
        sent.push(body?.variables?.body ?? '')
        await route.fulfill({ json: { data: { insert_coach_posts_one: { id: 'new' } } } })
        return
      }
      if (query.includes('ListCoachPosts')) {
        await route.fulfill({ json: { data: { coach_posts: [] } } })
        return
      }
      await route.fallback()
    })

    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/activity')

    const composer = page.getByTestId('coach-post-composer')
    const submit = composer.getByTestId('coach-post-submit')
    await expect(submit).toBeDisabled()

    await composer.getByLabel('Message à vos athlètes').fill('  Bravo   à tous !  ')
    await submit.click()

    await expect(composer).toContainText(/Message publié( chez \d+ clients? actifs?)?\./)
    await expect(composer.getByLabel('Message à vos athlètes')).toHaveValue('')
    expect(sent).toEqual(['Bravo à tous !'])

    // Raccourci clavier Ctrl + Entrée.
    const textarea = composer.getByLabel('Message à vos athlètes')
    await textarea.fill('Séance de mobilité demain')
    await textarea.press('Control+Enter')
    await expect(textarea).toHaveValue('')
    expect(sent).toEqual(['Bravo à tous !', 'Séance de mobilité demain'])
  })

  test('retirer un message publié demande confirmation', async ({ page }) => {
    const deleted: string[] = []
    await mockCoachPortfolio(page)
    await page.route(NHOST_GRAPHQL_URL, async (route) => {
      const body = route.request().postDataJSON() as {
        query?: string
        variables?: { id?: string }
      } | null
      const query = body?.query ?? ''
      if (query.includes('ListCoachPosts')) {
        // Le coach connecté = sujet du JWT envoyé avec la requête.
        const token = (route.request().headers().authorization ?? '').replace(/^Bearer /, '')
        const payload = token.split('.')[1] ?? ''
        const me = payload
          ? (JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: string }).sub ?? null
          : null
        await route.fulfill({
          json: {
            data: {
              coach_posts: [
                {
                  id: 'post-e2e',
                  coach_id: me,
                  body: 'Message E2E à retirer',
                  created_at: new Date().toISOString(),
                  coach: { id: me, display_name: 'Coach E2E', avatar_url: null, is_premium: false },
                },
              ],
            },
          },
        })
        return
      }
      if (query.includes('DeleteCoachPost')) {
        deleted.push(body?.variables?.id ?? '')
        await route.fulfill({ json: { data: { delete_coach_posts_by_pk: { id: 'post-e2e' } } } })
        return
      }
      await route.fallback()
    })

    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/activity')

    const recent = page.getByTestId('coach-post-recent')
    await expect(recent).toContainText('Message E2E à retirer', { timeout: 30_000 })
    await recent.getByRole('button', { name: 'Supprimer le message' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog.getByRole('heading', { name: 'Retirer ce message ?' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Garder' }).click()
    expect(deleted).toEqual([])

    await recent.getByRole('button', { name: 'Supprimer le message' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Retirer' }).click()
    await expect.poll(() => deleted).toEqual(['post-e2e'])
  })
})
