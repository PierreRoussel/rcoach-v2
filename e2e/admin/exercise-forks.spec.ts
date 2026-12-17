import { test, expect } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { dismissAccountDialogs, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

const pendingFork = {
  id: 'fork-1',
  name: 'Seated squat',
  name_fr: 'Squat',
  muscle_group: 'legs',
  secondary_muscle_groups: ['glutes'],
  equipment: 'barbell',
  equipment_options: ['barbell'],
  is_public: false,
  tracking_mode: 'auto',
  created_by: 'u-1',
  forked_from_id: 'base-1',
  fork_status: 'pending',
  created_at: '2026-12-10T10:00:00Z',
  creator: { id: 'u-1', display_name: 'Léa' },
  forked_from: {
    id: 'base-1',
    name: 'Seated squat',
    name_fr: 'Squat assis',
    muscle_group: 'legs',
    secondary_muscle_groups: ['glutes'],
    equipment: 'barbell',
    tracking_mode: 'auto',
  },
}

test.describe('admin catalogue : exercices modifiés', () => {
  test.skip(!account, 'Pas de .local/test-account.md')

  test('affiche le diff et valide la copie pour tous', async ({ page }) => {
    let approvedForkId: string | null = null
    await page.route(/\/v1(\/graphql)?$/, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('GetMyProfile')) {
        const response = await route.fetch()
        const json = await response.json()
        const profile = json?.data?.profiles?.[0]
        if (profile) profile.role = 'admin'
        await route.fulfill({ json })
        return
      }
      if (body.includes('ListPendingExerciseForks')) {
        await route.fulfill({ json: { data: { exercises: approvedForkId ? [] : [pendingFork] } } })
        return
      }
      if (body.includes('ListExerciseCatalogChanges')) {
        await route.fulfill({ json: { data: { exercise_catalog_changes: [] } } })
        return
      }
      if (body.includes('AdminApproveExerciseFork')) {
        approvedForkId = JSON.parse(body).variables.forkId
        await route.fulfill({
          json: { data: { admin_approve_exercise_fork: { id: 'base-1', name: 'Seated squat', name_fr: 'Squat' } } },
        })
        return
      }
      await route.continue()
    })

    await loginWithLocalAccount(page, account!)
    await page.goto('/coach/admin?tab=catalog')
    await dismissAccountDialogs(page)
    await prepareStablePage(page)

    await page.getByRole('tab', { name: 'Exercices modifiés' }).click()
    const row = page.getByTestId('exercise-fork-row')
    await expect(row).toContainText('Squat assis')
    await expect(row.getByTestId('exercise-fork-diff')).toContainText('Nom (FR)')
    await expect(row.getByTestId('exercise-fork-diff')).toContainText('Squat')
    await row.getByRole('button', { name: 'Valider pour tous' }).click()
    await expect(page.getByText('« Squat » est maintenant la version par défaut.')).toBeVisible()
    expect(approvedForkId).toBe('fork-1')
  })
})
