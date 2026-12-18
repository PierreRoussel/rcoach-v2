import { test, expect, type Page } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

/**
 * Catalogue public au-delà d'une page de la RPC (200 lignes max par appel) :
 * les groupes dos / épaules / jambes dépassent 100 fiches. Le mock découpe la
 * liste selon `p_limit` / `p_offset`, comme `list_public_exercises`.
 */
const LEGS_TOTAL = 279
const ALL_TOTAL = 205

function row(index: number, muscleGroup: string, prefix: string) {
  return {
    id: `${String(index).padStart(8, '0')}-aaaa-bbbb-cccc-dddddddddddd`,
    name: `${prefix} ${String(index).padStart(3, '0')}`,
    nameFr: `${prefix} ${String(index).padStart(3, '0')}`,
    muscleGroup,
    equipment: index % 2 === 0 ? 'barbell' : 'dumbbell',
    descriptionFr: null,
    coachingCues: { execution: 'Descendre en contrôle, remonter en poussant.' },
    demoFileId: null,
    demoPosterFileId: null,
    contentStatus: 'partial',
  }
}

const LEGS = Array.from({ length: LEGS_TOTAL }, (_, index) => row(index, 'legs', 'Squat variante'))
const ALL = Array.from({ length: ALL_TOTAL }, (_, index) =>
  row(index, index % 2 === 0 ? 'legs' : 'back', 'Mouvement'),
)

async function mockPagedCatalog(page: Page) {
  const calls: Array<{ muscleGroup: string | null; offset: number }> = []
  await page.route('**/*graphql*/v1', async (route) => {
    const body = route.request().postDataJSON() as {
      query?: string
      variables?: { muscleGroup?: string | null; limit?: number; offset?: number }
    }
    if (!body.query?.includes('list_public_exercises')) {
      await route.continue()
      return
    }
    const muscleGroup = body.variables?.muscleGroup ?? null
    const limit = body.variables?.limit ?? 100
    const offset = body.variables?.offset ?? 0
    calls.push({ muscleGroup, offset })
    const source = muscleGroup === 'legs' ? LEGS : muscleGroup ? [] : ALL
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: { list_public_exercises: { value: source.slice(offset, offset + limit) } },
      }),
    })
  })
  return calls
}

test.describe('exercise catalog pagination', () => {
  test('group page lists every sheet and its title gives the real count', async ({ page }) => {
    const calls = await mockPagedCatalog(page)
    await page.goto('/exercices/jambes')
    await prepareStablePage(page)

    await expect(page).toHaveTitle(/^Exercices pour les jambes : 279 fiches expliquées/)
    const list = page.getByTestId('exercise-group-list')
    await expect(list.getByRole('link')).toHaveCount(LEGS_TOTAL)
    await expect(list.getByRole('link', { name: /Squat variante 278/ })).toHaveAttribute(
      'href',
      '/exercices/jambes/squat-variante-278',
    )
    expect(calls.filter((call) => call.muscleGroup === 'legs').map((call) => call.offset)).toEqual([
      0, 200,
    ])
  })

  test('a sheet beyond the first page resolves', async ({ page }) => {
    await mockPagedCatalog(page)
    await page.goto('/exercices/jambes/squat-variante-250')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1, name: /Squat variante 250/ })).toBeVisible()
  })

  test('hub loads more sheets on demand and counts a whole group', async ({ page }) => {
    await mockPagedCatalog(page)
    await page.goto('/exercices')
    await prepareStablePage(page)

    const list = page.getByTestId('exercise-catalog-list')
    await expect(list.getByRole('link', { name: /^Mouvement/ })).toHaveCount(200)
    const more = page.getByRole('button', { name: 'Afficher plus de fiches' })
    await more.click()
    await expect(list.getByRole('link', { name: /^Mouvement/ })).toHaveCount(ALL_TOTAL)
    await expect(more).toHaveCount(0)

    await page.getByRole('button', { name: 'Jambes', exact: true }).click()
    await expect(page.getByTestId('exercise-catalog-count')).toHaveText('279 fiches — Jambes')
    await expect(list.getByRole('link', { name: /^Squat variante/ })).toHaveCount(LEGS_TOTAL)
    await expect(more).toHaveCount(0)
  })
})
