import { readFile } from 'node:fs/promises'

import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { expectNoAxeViolations } from '../helpers/axe'
import { dayKey, mockAthleteDay, readPrivateRecords, writePrivateRecord } from '../helpers/private-data'
import { dismissAccountDialogs, NHOST_GRAPHQL_URL, prepareStablePage, waitForNetworkQuiet } from '../helpers/stable'

/**
 * Suivi du cycle : tout vit dans le navigateur. Le parcours complet est joué pendant que
 * chaque requête sortante est enregistrée, puis relue.
 */
const account = readLocalTestAccount()

// Quatre débuts, donc trois cycles : assez pour une estimation tirée de ses seules dates.
const PERIODS = [-115, -86, -57, -28].map((offset) => ({ start: dayKey(offset), end: dayKey(offset + 4) }))
const TRACKING = {
  active: true, consentAt: '2026-01-01T00:00:00Z', discoveryDismissed: true, firstDateSkipped: true, copySuggested: true,
  heavy: true, longPeriodAdviceOn: dayKey(), periods: PERIODS, symptoms: { [dayKey(-28)]: ['Crampes'] },
}

/** Toutes les requêtes sortantes, quel que soit l'hôte (les fichiers du serveur local exceptés). */
function recordRequests(page: Page) {
  const sent: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (['127.0.0.1', 'localhost'].includes(url.hostname) && request.method() === 'GET') return
    if (['data:', 'blob:'].includes(url.protocol)) return
    sent.push(`${request.method()} ${request.url()} ${request.postData() ?? ''}`)
  })
  return sent
}

async function signIn(page: Page) {
  await loginWithLocalAccount(page, account!)
  await dismissAccountDialogs(page)
}

async function openWith(page: Page, data: Record<string, unknown>, path: string) {
  await expect.poll(async () => (await page.evaluate(() => indexedDB.databases())).map((db) => db.name)).toContain('rcoach-private')
  await writePrivateRecord(page, data)
  await page.goto(path)
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Se déconnecter' }).click()
  await page.getByRole('alertdialog', { name: 'Se déconnecter ?' }).getByRole('button', { name: 'Se déconnecter' }).click()
}

const pageText = (page: Page) => page.locator('main').innerText()

test.describe('Mon cycle', () => {
  test.skip(!account, 'Pas de compte de test')

  test('parcours complet sans qu’aucune donnée ne quitte l’appareil', async ({ page }) => {
    test.setTimeout(120_000)
    const sent = recordRequests(page)
    await mockAthleteDay(page)
    await signIn(page)

    // Découverte, puis accord : rien n'est coché d'avance, rien n'est noté sans lui.
    await page.getByRole('link', { name: 'Découvrir' }).click()
    const agree = page.getByRole('checkbox', { name: /J’accepte de noter ces données/ })
    await expect(agree).not.toBeChecked()
    await page.getByRole('button', { name: 'Activer le suivi' }).click()
    await expect(page.getByRole('alert')).toContainText('Cochez la case')
    expect((await readPrivateRecords(page))[0]?.data).not.toHaveProperty('active')
    await agree.click()
    await page.getByRole('button', { name: 'Activer le suivi' }).click()

    // Première date, puis durée déclarée : l'estimation vient d'elle, pas d'une moyenne.
    const first = dayKey(-20)
    await page.getByLabel('Quand ont commencé vos dernières règles ?').fill(first)
    await page.getByRole('button', { name: 'Enregistrer' }).first().click()
    await expect(page.getByText('L’estimation se construit avec vos dates.')).toBeVisible()
    await page.getByLabel('Le plus court').selectOption('26')
    await page.getByLabel('Le plus long').selectOption('33')
    await page.getByRole('button', { name: 'Enregistrer' }).first().click()
    await expect(page.getByText('D’après la durée que vous avez indiquée : 26 à 33 jours.')).toBeVisible()

    await page.getByRole('button', { name: 'Crampes' }).click()
    await expect(page.getByText(/parlez-en à un médecin/)).toBeVisible()

    // Correction : une date impossible est refusée, une bonne est gardée.
    await page.getByRole('button', { name: /Toucher pour corriger/ }).click()
    const sheet = page.getByRole('dialog', { name: 'Corriger ces règles' })
    await sheet.getByLabel('Dernier jour').fill(dayKey(-22))
    await sheet.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(sheet.getByRole('alert')).toContainText('La fin doit être après le début.')
    await sheet.getByLabel('Dernier jour').fill(dayKey(-16))
    await sheet.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(sheet).toBeHidden()

    // Les autres écrans qui lisent le suivi.
    for (const path of ['/app/planning', '/app/goals', '/app/diet', '/app']) {
      await page.goto(path)
      await waitForNetworkQuiet(page)
    }
    await page.goto('/app/suivi')
    await expect(page.getByRole('button', { name: 'Crampes' })).toHaveAttribute('aria-pressed', 'true')
    expect((await readPrivateRecords(page))[0]!.data).toMatchObject({
      active: true, periods: [{ start: first, end: dayKey(-16) }], declared: { shortest: 26, longest: 33 }, symptoms: { [dayKey()]: ['Crampes'] },
    })

    expect(sent.length).toBeGreaterThan(10)
    const traffic = sent.join('\n')
    expect(traffic).not.toMatch(/Crampes|sympt[oô]m|menstru|règles|"periods"|rcoach-private/i)
    // Les dates notées sont aussi des jours ordinaires du journal : on vérifie qu'aucune n'est
    // envoyée seule comme valeur (les listes demandent des plages ou aujourd'hui).
    expect(traffic).not.toContain(`"${first}"`)
    expect(traffic).not.toContain(`"${dayKey(-16)}"`)
  })

  test('le réseau ne révèle pas si le suivi est actif', async ({ page }) => {
    test.setTimeout(120_000)
    await mockAthleteDay(page)
    await signIn(page)
    const operations = async (data: Record<string, unknown>) => {
      await openWith(page, data, '/app/profile')
      // Les dernières requêtes du profil ne doivent pas être comptées dans un seul des deux passages.
      await waitForNetworkQuiet(page)
      // Demandée une seule fois par appareil : sans cet oubli, elle n'apparaît qu'au premier passage,
      // que le suivi soit actif ou non.
      await page.evaluate(() => localStorage.removeItem('rcoach:activities-available'))
      const names = new Set<string>()
      const listen = (request: { url(): string; postData(): string | null }) => {
        if (NHOST_GRAPHQL_URL.test(request.url())) names.add(/(?:query|mutation)\s+(\w+)/.exec(request.postData() ?? '')?.[1] ?? '?')
      }
      page.on('request', listen)
      for (const path of ['/app', '/app/planning', '/app/goals', '/app/diet', '/app/suivi']) {
        await page.goto(path)
        await waitForNetworkQuiet(page)
      }
      page.off('request', listen)
      return [...names].sort()
    }
    expect(await operations(TRACKING)).toEqual(await operations({ active: false }))
  })

  test('calendrier : noter, annuler, et annonce au lecteur d’écran', async ({ page }) => {
    await mockAthleteDay(page)
    await signIn(page)
    await openWith(page, TRACKING, '/app/planning')
    await expect(page.getByText('Règles notées').first()).toBeVisible()
    const noted = page.getByRole('button', { name: /règles notées/ })
    const start = page.getByRole('button', { name: 'Mes règles ont commencé', exact: true })
    await expect(start).toBeVisible()
    const before = await noted.count()
    await start.click()
    await expect(noted).toHaveCount(before + 1)
    await expect(page.getByRole('button', { name: 'Règles terminées' })).toBeVisible()
    await page.getByRole('button', { name: 'Annuler' }).click()
    await expect(noted).toHaveCount(before)
  })

  test('copie : exporter, tout effacer, importer redonne le même suivi', async ({ page }) => {
    const mutations = await mockAthleteDay(page)
    await signIn(page)
    await openWith(page, TRACKING, '/app/suivi/reglages')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exporter une copie' }).click()
    const file = await download
    expect(file.suggestedFilename()).toBe(`rcoach-copie-${dayKey()}.json`)
    const path = (await file.path())!
    expect(await readFile(path, 'utf8')).not.toContain('@')

    await page.getByRole('button', { name: 'Tout effacer' }).click()
    const dialog = page.getByRole('alertdialog')
    const markers = dialog.getByRole('checkbox', { name: /Effacer aussi en ligne/ })
    await expect(markers).not.toBeChecked()
    await markers.click()
    await dialog.getByRole('button', { name: 'Tout effacer' }).click()
    await expect(page.getByRole('button', { name: 'Activer le suivi' })).toBeVisible()
    await expect.poll(() => mutations.map((mutation) => mutation.name)).toContain('DeleteMyWorkoutAdjustments')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Activer le suivi' })).toBeVisible()
    expect(JSON.stringify(await readPrivateRecords(page))).not.toMatch(/Crampes|\d{4}-\d{2}-\d{2}/)

    const input = page.getByLabel('Fichier de copie')
    await input.setInputFiles({ name: 'faux.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"autre"}') })
    await expect(page.getByText('Rien n’a été modifié.', { exact: false })).toBeVisible()
    await input.setInputFiles(path)
    const importDialog = page.getByRole('alertdialog', { name: 'Importer cette copie ?' })
    await expect(importDialog).toContainText('4 dates de règles')
    await importDialog.getByRole('button', { name: 'Importer' }).click()
    await expect(importDialog.getByRole('alert')).toBeVisible()
    await importDialog.getByRole('checkbox').click()
    await importDialog.getByRole('button', { name: 'Importer' }).click()
    await expect(page.getByText('Prochaines règles estimées')).toBeVisible()
    expect((await readPrivateRecords(page))[0]!.data).toMatchObject({ active: true, heavy: true, periods: PERIODS, symptoms: TRACKING.symptoms })
  })

  test('un autre compte ne voit rien ; à la déconnexion, garder ou effacer', async ({ page }) => {
    await mockAthleteDay(page)
    await signIn(page)
    await openWith(page, TRACKING, '/app')
    // Même appareil, données d'un autre compte.
    await writePrivateRecord(page, TRACKING, '99999999-9999-4999-8999-999999999999')
    await page.goto('/app/suivi')
    await expect(page.getByRole('button', { name: 'Activer le suivi' })).toBeVisible()
    await page.goto('/app/planning')
    await expect(page.getByText('Règles notées')).toHaveCount(0)

    // La révocation du jeton est interceptée : la session partagée des autres tests reste valable.
    await page.route(/\/v1\/signout$/, (route) => route.fulfill({ json: 'OK' }))
    await openWith(page, TRACKING, '/app/profile')
    await signOut(page)
    const dialog = page.getByRole('alertdialog', { name: 'Garder mon suivi sur cet appareil ?' })
    await dialog.getByRole('button', { name: 'Garder mon suivi' }).click()
    await expect(page).toHaveURL(/\/auth\/login/)
    expect((await readPrivateRecords(page))[0]!.data).toMatchObject({ active: true, periods: PERIODS })
  })

  test('« L’effacer » vide l’appareil à la déconnexion', async ({ page }) => {
    await mockAthleteDay(page)
    await signIn(page)
    await page.route(/\/v1\/signout$/, (route) => route.fulfill({ json: 'OK' }))
    await openWith(page, TRACKING, '/app/profile')
    await signOut(page)
    await page.getByRole('alertdialog').getByRole('button', { name: 'L’effacer' }).click()
    await expect(page).toHaveURL(/\/auth\/login/)
    expect(await readPrivateRecords(page)).toEqual([])
  })

  test('messages : 90 jours sans date, jamais en pause', async ({ page }) => {
    await mockAthleteDay(page)
    await signIn(page)
    const old = { ...TRACKING, heavy: false, periods: [{ start: dayKey(-120), end: dayKey(-116) }] }
    await openWith(page, old, '/app/suivi')
    await expect(page.getByText('Plus de 3 mois sans date')).toBeVisible()
    await page.getByRole('button', { name: 'Mettre en pause' }).click()
    await expect(page.getByText('Suivi en pause.')).toBeVisible()
    await expect(page.getByText('Plus de 3 mois sans date')).toBeHidden()
    await openWith(page, { ...old, estimateEnabled: false }, '/app/suivi')
    await expect(page.getByRole('heading', { name: 'Règles notées' })).toBeVisible()
    await expect(page.getByText('Plus de 3 mois sans date')).toBeHidden()
  })

  for (const mode of ['light', 'dark'] as const) {
    test(`accessibilité et vocabulaire — ${mode === 'light' ? 'Crème' : 'Obsidienne'}`, async ({ page }) => {
      test.setTimeout(90_000)
      await page.addInitScript((value) => localStorage.setItem('rcoach-theme', JSON.stringify({ colorModePreference: value })), mode)
      await mockAthleteDay(page)
      await signIn(page)
      await openWith(page, { active: false }, '/app/suivi')
      await expect(page.getByRole('button', { name: 'Activer le suivi' })).toBeVisible()
      await prepareStablePage(page)
      await expectNoAxeViolations(page, [], 'main')
      const texts = [await pageText(page)]
      for (const [path, ready] of [['/app/suivi', 'Prochaines règles estimées'], ['/app/suivi/reglages', 'Vos données']] as const) {
        await openWith(page, TRACKING, path)
        await expect(page.getByText(ready).first()).toBeVisible()
        await prepareStablePage(page)
        await expectNoAxeViolations(page, [], 'main')
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `débordement ${path}`).toBeLessThanOrEqual(0)
        texts.push(await pageText(page))
      }
      expect(texts.join('\n')).not.toMatch(/ovul|fertil|\bphase/i)
    })
  }
})
