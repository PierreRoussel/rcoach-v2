import { expect, test, type Page } from '@playwright/test'

/**
 * Déploiement sécurité en deux phases (docs/deploiement-securite-2026-12.md) : la page de
 * séance partagée du nouveau front doit marcher avec la metadata de phase 1 (lecture
 * directe par jeton encore permise, pour l'APK installé) comme avec celle de phase 2
 * (lecture directe retirée). Elle passe dans les deux cas par get_shared_workout.
 */
const TOKEN = '00000000-0000-4000-8000-0000000000bb'

const SHARED_WORKOUT = {
  id: 'w-shared',
  title: 'Dos du mardi',
  started_at: '2026-03-03T18:00:00+00:00',
  ended_at: '2026-03-03T18:50:00+00:00',
  notes: null,
  share_token: TOKEN,
  user: { display_name: 'Lou' },
  workout_exercises: [
    {
      id: 'we-1',
      sort_order: 0,
      equipment: null,
      tracking_mode: null,
      exercise: {
        id: 'ex-1',
        name: 'Deadlift',
        name_fr: 'Soulevé de terre',
        muscle_group: 'back',
        secondary_muscle_groups: [],
        equipment: 'barbell',
      },
      sets: [
        { set_index: 0, weight_kg: 140, reps: 5, set_type: 'normal', duration_seconds: null, distance_km: null, rpe: null, completed_at: '2026-03-03T18:05:00+00:00' },
        { set_index: 1, weight_kg: 150, reps: 3, set_type: 'normal', duration_seconds: null, distance_km: null, rpe: null, completed_at: '2026-03-03T18:12:00+00:00' },
      ],
    },
  ],
  heart_rate: null,
}

type Phase = 'phase1' | 'phase2'

/** Simule le backend selon la phase ; renvoie les requêtes de lecture directe reçues. */
async function mockBackend(page: Page, phase: Phase) {
  const directReads: string[] = []
  await page.route(/graphql/, async (route) => {
    const body = route.request().postData() ?? ''
    if (body.includes('query GetSharedWorkout(')) {
      await route.fulfill({ json: { data: { get_shared_workout: { value: SHARED_WORKOUT } } } })
      return
    }
    if (body.includes('GetSharedWorkoutByToken') || body.includes('GetSharedWorkoutStoryExtras')) {
      directReads.push(body)
      if (phase === 'phase2') {
        // Plus de select public sur workouts : Hasura ne connaît plus le champ.
        await route.fulfill({
          json: { errors: [{ message: "field 'workouts' not found in type: 'query_root'" }] },
        })
        return
      }
      await route.fulfill({ json: { data: { workouts: [SHARED_WORKOUT] } } })
      return
    }
    await route.fallback()
  })
  return directReads
}

for (const phase of ['phase1', 'phase2'] as const) {
  test(`séance partagée par jeton affichée avec la metadata de ${phase}`, async ({ page }) => {
    const directReads = await mockBackend(page, phase)

    await page.goto(`/share/workout/${TOKEN}`)
    const story = page.getByTestId('story-data')
    await expect(story).toBeVisible({ timeout: 30_000 })
    await expect(story.getByText('Dos du mardi')).toBeVisible()
    await expect(page.getByText(/something went wrong|séance introuvable/i)).toHaveCount(0)
    // Le nouveau front ne dépend pas des droits de compatibilité.
    expect(directReads).toHaveLength(0)
  })
}
