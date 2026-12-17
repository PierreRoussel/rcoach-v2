import { expect, test } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

const account = readLocalCoachTestAccount()

test.describe('message du coach à ses athlètes', () => {
  test.skip(!account, 'Pas de compte coach local — skip messages coach')

  test('le coach publie un message depuis son dashboard', async ({ page }) => {
    const sent: string[] = []
    // Les messages sont simulés : les autres requêtes partent vers le vrai backend.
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
      await route.continue()
    })

    await loginWithLocalCoachAccount(page, account!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach')

    const composer = page.getByTestId('coach-post-composer')
    const submit = composer.getByTestId('coach-post-submit')
    await expect(submit).toBeDisabled()

    await composer.getByLabel('Message à vos athlètes').fill('  Bravo   à tous !  ')
    await submit.click()

    await expect(composer).toContainText('Message publié.')
    await expect(composer.getByLabel('Message à vos athlètes')).toHaveValue('')
    expect(sent).toEqual(['Bravo à tous !'])
  })
})
