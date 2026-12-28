import { test, expect, type Page } from '@playwright/test'

import { loginWithLocalAccount, readLocalTestAccount } from '../helpers/auth'
import { blockGraphqlMutations } from '../helpers/graphql-guard'
import { freezeClock, prepareStablePage } from '../helpers/stable'

const account = readLocalTestAccount()
const GRAPHQL_ENDPOINT = /\/v1(\/graphql)?$/

/**
 * Lectures de la roadmap servies par le test : compteurs et commentaires stables,
 * indépendants de la base (et du déploiement des tables roadmap).
 */
async function mockRoadmapQueries(page: Page) {
  await page.route(GRAPHQL_ENDPOINT, async (route) => {
    const query = (route.request().postDataJSON() as { query?: string } | null)?.query ?? ''
    if (/query\s+RoadmapStats\b/.test(query)) {
      await route.fulfill({
        json: {
          data: {
            roadmap_item_stats: [
              { item_slug: 'application-iphone', vote_count: 342, comment_count: 2 },
              { item_slug: 'import-hevy-strong', vote_count: 156, comment_count: 2 },
              { item_slug: 'rappels-intelligents', vote_count: 130, comment_count: 0 },
            ],
          },
        },
      })
      return
    }
    if (/query\s+MyRoadmapVotes\b/.test(query)) {
      await route.fulfill({ json: { data: { roadmap_votes: [] } } })
      return
    }
    if (/query\s+MyRoadmapSubmissions\b/.test(query)) {
      await route.fulfill({ json: { data: { roadmap_submissions: [] } } })
      return
    }
    if (/query\s+RoadmapComments(Public|User)\b/.test(query)) {
      await route.fulfill({
        json: {
          data: {
            roadmap_comments: [
              {
                id: '00000000-0000-4000-8000-000000000001',
                item_slug: 'import-hevy-strong',
                author_name: 'Pierre',
                author_is_team: true,
                body: 'Arrive avec la version 1.3.0. D’autres apps à importer ? Dites-le ici !',
                is_pinned: true,
                created_at: '2026-12-18T10:00:00Z',
              },
              {
                id: '00000000-0000-4000-8000-000000000002',
                item_slug: 'import-hevy-strong',
                author_name: 'Camille',
                author_is_team: false,
                body: '3 ans d’historique Strong, j’ai hâte !',
                is_pinned: false,
                created_at: '2026-12-18T12:00:00Z',
              },
            ],
          },
        },
      })
      return
    }
    await route.fallback()
  })
}

test.describe('roadmap publique', () => {
  test('visiteur : Kanban, fiche détaillée et invitation à se connecter', async ({ page }, testInfo) => {
    // Les commentaires affichent un âge relatif (« il y a 2 jours »).
    await freezeClock(page, new Date('2026-12-20T10:00:00'))
    await mockRoadmapQueries(page)
    await page.goto('/roadmap')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1, name: 'Ce qu’on construit pour toi' })).toBeVisible()
    await expect(page.getByTestId('roadmap-card-application-iphone')).toContainText('342')

    if (testInfo.project.name === 'chromium-desktop') {
      for (const status of ['idea', 'soon', 'in_progress', 'shipped']) {
        await expect(page.getByTestId(`roadmap-column-${status}`)).toBeVisible()
      }
      // Les idées sont triées par j'aime.
      await expect(page.getByTestId('roadmap-column-idea').locator('button').first()).toContainText('Rappels intelligents')
    } else {
      await expect(page.getByTestId('roadmap-column-shipped')).toBeHidden()
      await page.getByRole('tab', { name: /Disponible/ }).click()
      await expect(page.getByTestId('roadmap-column-shipped')).toBeVisible()
      await page.getByRole('tab', { name: /En cours/ }).click()
    }
    await expect(page).toHaveScreenshot('roadmap-board.png', { fullPage: false })

    await page.getByTestId('roadmap-card-import-hevy-strong').click()
    const detail = page.getByTestId('roadmap-detail')
    await expect(detail.getByRole('heading', { name: 'Import depuis Hevy et Strong' })).toBeVisible()
    await expect(detail.getByTestId('roadmap-vote-count')).toHaveText('156')
    await expect(detail.getByText('ÉQUIPE RCOACH')).toBeVisible()
    await expect(detail.getByTestId('roadmap-like-login')).toHaveAttribute('href', /returnTo=%2Froadmap%3Fcarte%3Dimport-hevy-strong/)
    await expect(page).toHaveScreenshot('roadmap-detail.png')
  })

  test('une fonctionnalité livrée ne se vote plus', async ({ page }) => {
    await mockRoadmapQueries(page)
    await page.goto('/roadmap?carte=catalogue-seances')
    const detail = page.getByTestId('roadmap-detail')
    await expect(detail.getByRole('heading', { name: 'Catalogue de séances' })).toBeVisible()
    await expect(detail.getByTestId('roadmap-like-login')).toHaveCount(0)
    await expect(detail.getByRole('link', { name: 'Essayer dans l’app' })).toBeVisible()
  })
})

test.describe('roadmap connectée', () => {
  test.skip(!account, 'Compte de test absent')

  test('j’aime, commentaire et proposition d’idée', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'chromium-desktop', 'Parcours d’écriture vérifié une fois')
    await loginWithLocalAccount(page, account!)
    const mutations = await blockGraphqlMutations(page)
    await mockRoadmapQueries(page)

    await page.goto('/roadmap?carte=application-iphone')
    const detail = page.getByTestId('roadmap-detail')
    await expect(detail.getByTestId('roadmap-vote-count')).toHaveText('342')
    await detail.getByTestId('roadmap-like').click()
    await expect(detail.getByTestId('roadmap-vote-count')).toHaveText('343')
    await expect(detail.getByTestId('roadmap-like')).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => mutations.map((m) => m.name)).toContain('InsertRoadmapVote')
    expect(mutations.find((m) => m.name === 'InsertRoadmapVote')?.variables).toEqual({ slug: 'application-iphone' })

    await detail.getByLabel('Ajouter un commentaire').fill('Vivement la version iPhone')
    await detail.getByRole('button', { name: 'Publier' }).click()
    await expect.poll(() => mutations.map((m) => m.name)).toContain('InsertRoadmapComment')

    await detail.getByRole('button', { name: 'Fermer' }).click()
    await expect(detail).toBeHidden()
    await page.getByTestId('roadmap-open-idea').click()
    const dialog = page.getByTestId('roadmap-submit')
    await dialog.getByRole('button', { name: 'Envoyer mon idée' }).click()
    await expect(dialog.getByText('Décris ton idée en une phrase.')).toBeVisible()

    await dialog.getByLabel('Ton idée en une phrase').fill('Rappels de séance intelligents')
    await expect(dialog.getByTestId('roadmap-similar')).toContainText('Rappels intelligents')
    await dialog.getByLabel('Quel problème veux-tu résoudre ?').fill('J’oublie mes séances du soir.')
    await dialog.getByRole('button', { name: 'Envoyer mon idée' }).click()
    await expect(dialog).toBeHidden()
    const submission = mutations.find((m) => m.name === 'InsertRoadmapSubmission')
    expect(submission?.variables).toMatchObject({
      object: { kind: 'idea', title: 'Rappels de séance intelligents', platform: '', app_version: '' },
    })

    await page.getByTestId('roadmap-open-bug').click()
    await expect(dialog.getByRole('tab', { name: 'Signaler un bug' })).toHaveAttribute('aria-selected', 'true')
    await expect(dialog.getByText('La version de l’app et ton appareil sont joints automatiquement.')).toBeVisible()
  })
})
