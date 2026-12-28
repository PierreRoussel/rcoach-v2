import { test, expect } from '@playwright/test'

import { prepareStablePage } from '../helpers/stable'

/** Valid UUID shape so Hasura accepts the variable; token itself is unknown. */
const UNKNOWN_SHARE_TOKEN = '00000000-0000-4000-8000-000000000001'

test.describe('share import routes', () => {
  // Jeton inconnu : la base répond sans erreur, avec un résultat vide.
  test.beforeEach(async ({ page }) => {
    await page.route(/graphql/, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('query GetSharedWorkout(')) {
        await route.fulfill({ json: { data: { get_shared_workout: null } } })
        return
      }
      if (body.includes('GetSharedTemplateByToken')) {
        await route.fulfill({ json: { data: { workout_templates: [] } } })
        return
      }
      await route.fallback()
    })
  })

  test('shared workout unknown token shows French error (no TanStack crash)', async ({
    page,
  }) => {
    await page.goto(`/share/workout/${UNKNOWN_SHARE_TOKEN}`)
    await prepareStablePage(page)

    await expect(page.getByText(/séance introuvable/i)).toBeVisible()
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0)
  })

  test('shared template unknown token shows French error (no TanStack crash)', async ({
    page,
  }) => {
    await page.goto(`/share/template/${UNKNOWN_SHARE_TOKEN}`)
    await prepareStablePage(page)

    await expect(page.getByText(/modèle introuvable/i)).toBeVisible()
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0)
  })
  for (const kind of ['workout', 'template'] as const) {
    test(`shared ${kind} page is noindex with its own title`, async ({ page }) => {
      await page.goto(`/share/${kind}/${UNKNOWN_SHARE_TOKEN}`)
      await prepareStablePage(page)

      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow')
      await expect(page).toHaveTitle(kind === 'workout' ? /^Séance partagée — RCoach$/ : /^Modèle de séance partagé — RCoach$/)
      await expect(page.locator('meta[property="og:image:alt"]')).toHaveCount(1)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        `https://rcoach.fr/share/${kind}/${UNKNOWN_SHARE_TOKEN}`,
      )
    })
  }

  test('shared template: raw Hasura error is replaced by a French message', async ({ page }) => {
    const rawMessage = 'database query error: invalid input syntax for type uuid'
    await page.route(/graphql/, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('workout_templates')) {
        await route.fulfill({ json: { errors: [{ message: rawMessage }] } })
        return
      }
      await route.fallback()
    })

    await page.goto(`/share/template/${UNKNOWN_SHARE_TOKEN}`)
    await prepareStablePage(page)

    await expect(page.getByText('Modèle introuvable.')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(rawMessage)).toHaveCount(0)
  })
})

const MOCK_SHARE_TOKEN = '00000000-0000-4000-8000-0000000000aa'

test.describe('shared workout data story', () => {
  test('anonymous visitor sees the data story without history tiles', async ({ page }) => {
    await page.route(/graphql/, async (route) => {
      const body = route.request().postData() ?? ''
      // Fonction get_shared_workout pas encore déployée : repli sur les anciennes requêtes.
      if (body.includes('query GetSharedWorkout(')) {
        await route.fulfill({
          json: {
            errors: [{ message: "field 'get_shared_workout' not found in type: 'query_root'" }],
          },
        })
        return
      }
      if (body.includes('GetSharedWorkoutStoryExtras')) {
        await route.fulfill({
          json: {
            data: {
              workouts: [
                {
                  id: 'w-shared',
                  workout_exercises: [
                    {
                      id: 'we-1',
                      sets: [
                        { set_index: 0, completed_at: '2026-03-02T18:05:00Z' },
                        { set_index: 1, completed_at: '2026-03-02T18:09:00Z' },
                      ],
                    },
                  ],
                  heart_rate: null,
                },
              ],
            },
          },
        })
        return
      }
      if (body.includes('GetSharedWorkoutByToken')) {
        await route.fulfill({
          json: {
            data: {
              workouts: [
                {
                  id: 'w-shared',
                  title: 'Push du lundi',
                  started_at: '2026-03-02T18:00:00Z',
                  ended_at: '2026-03-02T18:45:00Z',
                  notes: null,
                  share_token: MOCK_SHARE_TOKEN,
                  user: { display_name: 'Alex' },
                  workout_exercises: [
                    {
                      id: 'we-1',
                      sort_order: 0,
                      equipment: null,
                      tracking_mode: null,
                      exercise: {
                        id: 'ex-1',
                        name: 'Bench press',
                        name_fr: 'Développé couché',
                        muscle_group: 'chest',
                        equipment: 'barbell',
                      },
                      sets: [
                        { set_index: 0, weight_kg: 80, reps: 8, set_type: 'normal', duration_seconds: null, distance_km: null, rpe: null },
                        { set_index: 1, weight_kg: 85, reps: 6, set_type: 'normal', duration_seconds: null, distance_km: null, rpe: null },
                      ],
                    },
                  ],
                },
              ],
            },
          },
        })
        return
      }
      await route.fallback()
    })

    await page.goto(`/share/workout/${MOCK_SHARE_TOKEN}`)
    const story = page.getByTestId('story-data')
    await expect(story).toBeVisible({ timeout: 30_000 })
    await expect(story.getByText('Push du lundi')).toBeVisible()
    await expect(story.getByText('Tonnage', { exact: true })).toBeVisible()
    // Pas d'historique lisible en public : ni record ni progression.
    await expect(story.getByText('Meilleure série')).toBeVisible()
    await expect(story.getByText('Plus forte progression')).toHaveCount(0)
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0)
  })
})

test.describe('shared workout read by token only (audit H2)', () => {
  test('la page lit la séance via get_shared_workout et son jeton', async ({ page }) => {
    const tokens: unknown[] = []
    await page.route(/graphql/, async (route) => {
      const body = route.request().postData() ?? ''
      if (body.includes('query GetSharedWorkout(')) {
        tokens.push((JSON.parse(body) as { variables?: { token?: unknown } }).variables?.token)
        await route.fulfill({
          json: {
            data: {
              get_shared_workout: {
                value: {
                  id: 'w-shared',
                  title: 'Jambes du jeudi',
                  started_at: '2026-03-05T18:00:00+00:00',
                  ended_at: '2026-03-05T18:50:00+00:00',
                  notes: null,
                  share_token: MOCK_SHARE_TOKEN,
                  user: { display_name: 'Sam' },
                  workout_exercises: [
                    {
                      id: 'we-1',
                      sort_order: 0,
                      equipment: null,
                      tracking_mode: null,
                      exercise: {
                        id: 'ex-1',
                        name: 'Squat',
                        name_fr: 'Squat',
                        muscle_group: 'legs',
                        secondary_muscle_groups: [],
                        equipment: 'barbell',
                      },
                      sets: [
                        { set_index: 0, weight_kg: 100, reps: 5, set_type: 'normal', duration_seconds: null, distance_km: null, rpe: null, completed_at: '2026-03-05T18:05:00+00:00' },
                        { set_index: 1, weight_kg: 105, reps: 5, set_type: 'normal', duration_seconds: null, distance_km: null, rpe: null, completed_at: '2026-03-05T18:10:00+00:00' },
                      ],
                    },
                  ],
                  heart_rate: null,
                },
              },
            },
          },
        })
        return
      }
      // Les anciennes lectures directes ne doivent plus être utilisées.
      if (body.includes('GetSharedWorkoutByToken') || body.includes('GetSharedWorkoutStoryExtras')) {
        await route.fulfill({ status: 500, json: { errors: [{ message: 'lecture directe interdite' }] } })
        return
      }
      await route.fallback()
    })

    await page.goto(`/share/workout/${MOCK_SHARE_TOKEN}`)
    const story = page.getByTestId('story-data')
    await expect(story).toBeVisible({ timeout: 30_000 })
    await expect(story.getByText('Jambes du jeudi')).toBeVisible()
    expect(tokens.length).toBeGreaterThan(0)
    expect(tokens.every((token) => token === MOCK_SHARE_TOKEN)).toBe(true)
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0)
  })
})
