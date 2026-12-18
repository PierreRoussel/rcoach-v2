import { strFromU8, unzipSync } from 'fflate'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()

/** SPEC-RGPD-004 / SPEC-ATH-012 : export des données en libre-service. */
test.describe('profil : export de mes données', () => {
  test.skip(!account, 'Pas de .local/test-account.md — skip export RGPD')
  test.use({ viewport: { width: 390, height: 844 } })

  test('le bouton télécharge une archive ZIP avec les sections attendues', async ({ page }) => {
    test.setTimeout(120_000)
    await loginWithLocalAccount(page, account!)
    await page.goto('/app/profile/settings')
    await prepareStablePage(page)

    const section = page.getByTestId('account-data-export')
    await section.scrollIntoViewIfNeeded()
    await expect(section.getByRole('heading', { name: 'Exporter mes données' })).toBeVisible()
    // Le bouton tonal ne se confond pas avec le fond surface2 du bloc.
    const [buttonBg, sectionBg] = await section.evaluate((element) => [
      getComputedStyle(element.querySelector('button')!).backgroundColor,
      getComputedStyle(element).backgroundColor,
    ])
    expect(buttonBg).not.toBe(sectionBg)

    const downloadPromise = page.waitForEvent('download', { timeout: 90_000 })
    await section.getByRole('button', { name: 'Exporter mes données' }).click()
    const download = await downloadPromise

    expect(download.suggestedFilename()).toMatch(/^rcoach-export-\d{4}-\d{2}-\d{2}\.zip$/)
    await expect(section.getByRole('status')).toContainText('téléchargée')

    const path = await download.path()
    const files = unzipSync(new Uint8Array(await readFile(path)))
    expect(Object.keys(files).sort()).toEqual([
      'LISEZMOI.txt',
      'journal-alimentaire.csv',
      'poids-et-mesures.csv',
      'rcoach-donnees.json',
      'seances-series.csv',
    ])

    const json = JSON.parse(strFromU8(files['rcoach-donnees.json']!)) as Record<string, unknown>
    for (const key of [
      'account',
      'profile',
      'consents',
      'goals',
      'body',
      'workouts',
      'workout_templates',
      'nutrition',
      'social',
      'subscriptions',
      'counts',
    ]) {
      expect(json, key).toHaveProperty(key)
    }
    expect((json.account as { email: string }).email.toLowerCase()).toBe(
      account!.email.toLowerCase(),
    )
    expect(Array.isArray(json.workouts)).toBe(true)

    expect(strFromU8(files['seances-series.csv']!)).toMatch(/^title,start_time,end_time/)
    expect(strFromU8(files['journal-alimentaire.csv']!)).toContain('Date;Repas;Aliment')
  })
})
