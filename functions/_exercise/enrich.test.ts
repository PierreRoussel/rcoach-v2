import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { enrichExerciseContent } from './enrich.ts'
import { isSameMovementName } from './wger.ts'

const EXERCISE_ID = '11111111-1111-1111-1111-111111111111'
let exercise: Record<string, unknown>
let wgerName: string
let patches: Array<Record<string, unknown>>

beforeEach(() => {
  patches = []
  vi.stubEnv('NHOST_SUBDOMAIN', 'test')
  vi.stubEnv('NHOST_ADMIN_SECRET', 'admin-secret')
  vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
    if (String(url).includes('wger.de')) {
      return Response.json({
        results: [
          {
            id: 1,
            uuid: 'w',
            category: { id: 8, name: 'Arms' },
            translations: [{ id: 1, language: 2, name: wgerName, description: 'Texte wger' }],
          },
        ],
      })
    }
    const { query, variables } = JSON.parse(String(init?.body)) as {
      query: string
      variables: { patch?: Record<string, unknown> }
    }
    if (variables.patch) {
      patches.push(variables.patch)
      return Response.json({ data: { update_exercises_by_pk: { id: EXERCISE_ID } } })
    }
    return Response.json({
      data: query.includes('exercises_by_pk') ? { exercises_by_pk: exercise } : { exercises: [] },
    })
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function custom(name: string, isPublic = false) {
  return {
    id: EXERCISE_ID,
    name,
    name_fr: null,
    muscle_group: 'full_body',
    equipment: 'bodyweight',
    tracking_mode: 'auto',
    is_public: isPublic,
    content_status: 'pending',
  }
}

it('un exercice perso ne prend ni le nom ni le texte d’un mouvement voisin', async () => {
  exercise = custom('Hip extension')
  wgerName = 'Neck extension'
  await enrichExerciseContent(EXERCISE_ID)
  expect(patches).toHaveLength(1)
  expect(patches[0]).not.toHaveProperty('name_fr')
  expect(patches[0]).toMatchObject({ content_source: 'manual' })
  expect(JSON.stringify(patches[0])).not.toContain('Texte wger')
})

it('un exercice perso du même mouvement reçoit le contenu, jamais un autre nom', async () => {
  exercise = custom('Good morning barre')
  wgerName = 'Good morning'
  await enrichExerciseContent(EXERCISE_ID)
  expect(patches[0]).toMatchObject({ content_source: 'wger', description_fr: 'Texte wger' })
  expect(patches[0]).not.toHaveProperty('name_fr')
})

it('le catalogue public garde son nom français wger', async () => {
  exercise = custom('Hip stretch', true)
  wgerName = 'Étirement hip stretch'
  await enrichExerciseContent(EXERCISE_ID)
  expect(patches[0]).toMatchObject({ content_source: 'wger', name_fr: 'Étirement hip stretch' })
})

it('compare les mouvements sans l’équipement ni l’ordre des mots', () => {
  expect(isSameMovementName('Développé couché (Haltères)', 'developpe couche')).toBe(true)
  expect(isSameMovementName('Extension hip', 'Hip Extension')).toBe(true)
  expect(isSameMovementName('Front squat', 'Back squat')).toBe(false)
  expect(isSameMovementName('Machine', 'Barre')).toBe(false)
})
