import { test, expect } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

/** Valid UUID shape so Hasura accepts the variable; token itself is unknown. */
const UNKNOWN_SHARE_TOKEN = '00000000-0000-4000-8000-000000000001'

test.describe('share import routes', () => {
  test('shared workout unknown token shows French error (no TanStack crash)', async ({
    page,
  }) => {
    await page.goto(`/share/workout/${UNKNOWN_SHARE_TOKEN}`)
    await prepareStablePage(page)

    await expect(page.getByText(/séance introuvable|erreur graphql|configuration/i)).toBeVisible()
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0)
  })

  test('shared template unknown token shows French error (no TanStack crash)', async ({
    page,
  }) => {
    await page.goto(`/share/template/${UNKNOWN_SHARE_TOKEN}`)
    await prepareStablePage(page)

    await expect(page.getByText(/modèle introuvable|erreur graphql|configuration/i)).toBeVisible()
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0)
  })
})
