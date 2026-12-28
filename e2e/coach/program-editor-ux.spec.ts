import { expect, test, type Page } from '@playwright/test'

import { loginWithLocalCoachAccount, readLocalCoachTestAccount } from '../helpers/auth'
import { blockGraphqlMutations, type CapturedMutation } from '../helpers/graphql-guard'
import { prepareStablePage } from '../helpers/stable'

/**
 * Parcours coach « programme → client → prévu / fait » : validation du nom sous le champ,
 * garde des modifications non enregistrées, confirmation d'enregistrement, duplication
 * d'un programme, liens depuis la fiche client. Toutes les mutations sont interceptées.
 */
const coachAccount = readLocalCoachTestAccount()
const COPY_ID = '00000000-0000-4000-8000-00000000c0b1'

function respond(mutation: CapturedMutation) {
  if (mutation.name === 'InsertProgram') {
    const object = mutation.variables.object as Record<string, unknown>
    return {
      insert_programs_one: {
        id: COPY_ID,
        name: object.name,
        description: null,
        is_template: false,
        created_at: new Date().toISOString(),
        program_days: [],
      },
    }
  }
  if (mutation.name === 'InsertProgramSessions') {
    return { insert_program_sessions: { returning: [] } }
  }
  if (mutation.name === 'UpdateProgram') {
    const changes = mutation.variables.changes as Record<string, unknown>
    return { update_programs_by_pk: { id: mutation.variables.id, ...changes } }
  }
  return undefined
}

/** Ouvre le premier programme attribué du compte coach (seed `E2E — Programme coach`). */
async function openAssignedProgram(page: Page): Promise<string> {
  await loginWithLocalCoachAccount(page, coachAccount!)
  await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
  await page.goto('/coach/programs')
  const card = page.locator('a[href^="/coach/programs/"][aria-label*="séances réalisées"]').first()
  await expect(card.or(page.getByText('Aucun programme en cours chez un client.'))).toBeVisible({
    timeout: 30_000,
  })
  test.skip((await card.count()) === 0, 'Aucun programme attribué sur le compte coach de test')
  const href = (await card.getAttribute('href'))!
  await page.goto(href)
  await prepareStablePage(page)
  await expect(page.locator('#programName')).not.toHaveValue('', { timeout: 30_000 })
  return href
}

test.describe('éditeur de programme — parcours coach', () => {
  test.skip(!coachAccount, 'Pas de compte coach dans .local/test-account.md')

  test('nom vide signalé sous le champ, puis enregistrement confirmé', async ({ page }) => {
    const mutations = await blockGraphqlMutations(page, respond)
    await openAssignedProgram(page)

    const name = page.locator('#programName')
    const original = await name.inputValue()
    await name.fill('   ')
    await page.getByRole('button', { name: 'Enregistrer' }).filter({ visible: true }).click()
    await expect(name).toHaveAttribute('aria-invalid', 'true')
    await expect(name).toBeFocused()
    await expect(page.getByText('Donnez un nom au programme.')).toBeVisible()
    expect(mutations.filter((m) => m.name === 'UpdateProgram')).toHaveLength(0)

    await name.fill(`${original} v2`)
    await expect(page.getByText('Donnez un nom au programme.')).toHaveCount(0)
    await page.getByRole('button', { name: 'Enregistrer' }).filter({ visible: true }).click()
    await expect(
      page.locator('[data-sonner-toast]').filter({ hasText: 'Programme enregistré' }),
    ).toBeVisible()
    const update = mutations.find((m) => m.name === 'UpdateProgram')
    expect((update?.variables.changes as { name: string }).name).toBe(`${original} v2`)
  })

  test('quitter avec un en-tête modifié demande confirmation', async ({ page }) => {
    await blockGraphqlMutations(page, respond)
    const href = await openAssignedProgram(page)

    await page.locator('#programName').fill('Renommé sans enregistrer')
    await page.getByRole('link', { name: 'Programmes', exact: true }).filter({ visible: true }).first().click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog.getByRole('heading', { name: 'Quitter sans enregistrer ?' })).toBeVisible()
    await expect(dialog).toContainText('Vos changements (nom)')
    await dialog.getByRole('button', { name: 'Rester' }).click()
    await expect(page).toHaveURL(new RegExp(`${href}$`))
    await expect(page.locator('#programName')).toHaveValue('Renommé sans enregistrer')

    await page.getByRole('link', { name: 'Programmes', exact: true }).filter({ visible: true }).first().click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Quitter' }).click()
    await expect(page).toHaveURL(/\/coach\/programs$/)
  })

  test('dupliquer crée un brouillon sans client avec les mêmes séances', async ({ page }) => {
    const mutations = await blockGraphqlMutations(page, respond)
    await openAssignedProgram(page)
    const original = await page.locator('#programName').inputValue()

    await page.getByRole('button', { name: 'Dupliquer' }).click()
    await expect(page).toHaveURL(new RegExp(`/coach/programs/${COPY_ID}$`))
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Copie créée' })).toBeVisible()

    const insert = mutations.find((m) => m.name === 'InsertProgram')
    expect(insert?.variables.object).toMatchObject({
      name: `${original} (copie)`,
      athlete_id: null,
      status: 'draft',
      is_template: false,
    })
    const sessions = mutations.find((m) => m.name === 'InsertProgramSessions')
    const objects = sessions?.variables.objects as Array<Record<string, unknown>> | undefined
    expect(objects?.length ?? 0).toBeGreaterThan(0)
    expect(objects?.every((o) => o.program_id === COPY_ID && o.template_snapshot)).toBe(true)
  })

  test('la fiche client mène au programme et au prévu / réalisé', async ({ page }) => {
    await blockGraphqlMutations(page, respond)
    await loginWithLocalCoachAccount(page, coachAccount!)
    await page.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await page.goto('/coach/clients')
    const client = page.locator('#coach-main a[href^="/coach/clients/"]').first()
    await expect(client).toBeVisible({ timeout: 30_000 })
    await page.goto((await client.getAttribute('href'))!)

    const links = page.getByTestId('client-program-links')
    await expect(page.getByTestId('client-tile-calendar')).toBeVisible({ timeout: 30_000 })
    test.skip((await links.count()) === 0, 'Aucun programme en cours pour ce client')
    await expect(links.getByRole('link', { name: 'Prévu / réalisé' })).toHaveAttribute(
      'href',
      /\/coach\/programs\/[0-9a-f-]{36}\/analytics$/,
    )
    await links.getByRole('link', { name: 'Modifier le programme' }).click()
    await expect(page).toHaveURL(/\/coach\/programs\/[0-9a-f-]{36}$/)
    await expect(page.locator('#programName')).not.toHaveValue('', { timeout: 30_000 })
  })
})
