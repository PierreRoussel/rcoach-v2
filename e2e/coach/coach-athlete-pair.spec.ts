import { expect, test, type Page } from '@playwright/test'

import { E2E_PROGRAM_NAME, isE2eProgramScheduledOn } from '../../scripts/lib/e2e-coach-seed.mjs'
import { loginWithLocalAccount, loginWithLocalCoachAccount, readLocalCoachPair } from '../helpers/auth'
import { NHOST_GRAPHQL_URL } from '../helpers/stable'

/**
 * Parcours réel coach ↔ athlète (audit P0-08), sans mock réseau.
 * Prérequis : `node scripts/seed-e2e-coach.mjs` puis les 4 lignes de la paire
 * dans `.local/test-account.md` (voir e2e/README.md). Absent → skip.
 */
const pair = readLocalCoachPair()

type SeedProgram = { start_date: string | null; program_sessions: Array<{ week_index: number; day_of_week: number }> }

/**
 * Lecture seule : le programme du seed a-t-il une séance aujourd'hui ? Le seed est daté
 * (séance posée le jour où il a été joué) : un autre jour, le parcours ne peut pas réussir.
 * `null` si la lecture échoue (on laisse alors le test s'exécuter normalement).
 */
async function readSeedFreshness(page: Page, graphqlRequest: Promise<{ url: string; authorization: string }>) {
  const { url, authorization } = await graphqlRequest
  const response = await page.request.post(url, {
    headers: { authorization, 'content-type': 'application/json' },
    data: {
      query: `query E2eSeedFreshness($name: String!) {
        programs(where: { name: { _eq: $name } }) { start_date program_sessions { week_index day_of_week } }
      }`,
      variables: { name: E2E_PROGRAM_NAME },
    },
  })
  const body = (await response.json().catch(() => null)) as { data?: { programs?: SeedProgram[] } } | null
  const programs = body?.data?.programs
  if (!programs) return null
  return programs.some((program) => isE2eProgramScheduledOn(program, new Date()))
}

test.describe('coach ↔ athlete real pair', () => {
  test.skip(!pair, 'Paire coach/athlète absente de .local/test-account.md')

  test('athlete sees and starts the coach session, coach sees the client file', async ({ browser }) => {
    // Deux comptes, deux connexions réelles (formulaire si le cache de session a expiré) :
    // `submitLogin` réessaie quand Nhost limite les connexions, d'où un délai large.
    test.setTimeout(240_000)
    const athleteContext = await browser.newContext()
    const athletePage = await athleteContext.newPage()
    const graphqlRequest = athletePage
      .waitForRequest((request) => NHOST_GRAPHQL_URL.test(request.url()) && Boolean(request.headers().authorization), {
        timeout: 120_000,
      })
      .then((request) => ({ url: request.url(), authorization: request.headers().authorization! }))
    await loginWithLocalAccount(athletePage, pair!.athlete)
    const seedIsFresh = await readSeedFreshness(athletePage, graphqlRequest)
    if (seedIsFresh === false) await athleteContext.close()
    test.skip(
      seedIsFresh === false,
      `Seed coach/athlète périmé : aucune séance « ${E2E_PROGRAM_NAME} » aujourd'hui. Rejouer node scripts/seed-e2e-coach.mjs.`,
    )
    // P1-04 : la séance coach du jour est visible sur l'accueil.
    await athletePage.goto('/app')
    await expect(athletePage.getByText('E2E — Séance du jour').first()).toBeVisible({ timeout: 20_000 })
    await athletePage.goto('/app/sessions')
    await expect(athletePage.getByText('E2E — Programme coach')).toBeVisible({ timeout: 20_000 })
    // Séances coach : la ligne ouvre un aperçu lecture seule, « Démarrer » s'y trouve.
    await athletePage.getByTestId('coach-session-row').filter({ hasText: 'E2E — Séance du jour' }).first().click()
    const preview = athletePage.getByTestId('coach-session-preview')
    await expect(preview).toBeVisible()
    // « Démarrer » est dans le pied de la modale, hors du bloc d'aperçu.
    await athletePage.getByRole('dialog', { name: 'E2E — Séance du jour' }).getByRole('button', { name: 'Démarrer' }).click()
    await athletePage.waitForURL(/\/app\/workout\/active/, { timeout: 20_000 })
    await athleteContext.close()

    const coachContext = await browser.newContext()
    const coachPage = await coachContext.newPage()
    await loginWithLocalCoachAccount(coachPage, pair!.coach)
    await coachPage.waitForURL(/\/(app|coach)(\/|$)/, { timeout: 45_000 })
    await coachPage.goto('/coach/clients')
    await coachPage.getByRole('link', { name: /Athlète E2E/ }).first().click()
    await expect(coachPage.getByTestId('coach-client-detail')).toBeVisible({ timeout: 20_000 })
    await coachContext.close()
  })
})
