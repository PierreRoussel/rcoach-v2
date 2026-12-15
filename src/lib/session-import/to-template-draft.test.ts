import { describe, expect, it } from 'vitest'

import type { Exercise } from '@/lib/graphql/operations'
import { parseSessionText } from '@/lib/session-import/parse-text'
import { importedSessionSchema, parseImportedSession } from '@/lib/session-import/schema'
import {
  buildImportedTemplateDraft,
  buildReviewItems,
  collectReviewAlerts,
  hasBlockingAlerts,
} from '@/lib/session-import/to-template-draft'

const catalog: Exercise[] = [
  { id: 'pullup', name: 'Pull Up', name_fr: 'Tractions', muscle_group: 'back', equipment: 'bodyweight', is_public: true },
  { id: 'pushup', name: 'Push Up', name_fr: 'Pompes', muscle_group: 'chest', equipment: 'bodyweight', is_public: true },
  { id: 'squat', name: 'Squat', name_fr: 'Squat', muscle_group: 'legs', equipment: 'barbell', is_public: true },
]

describe('to-template-draft', () => {
  it('construit un brouillon avec supersets, repos et champs de prescription', () => {
    const session = parseSessionText(`Haut du corps
Repos 2 min
A1 Tractions 3xAMRAP
A2 Pompes 3x15
Squat 4x6-8 @100kg tempo 3110 RPE 8`)
    const items = buildReviewItems(session, catalog)
    const alerts = collectReviewAlerts(session, items)
    expect(hasBlockingAlerts(alerts)).toBe(false)

    const draft = buildImportedTemplateDraft(session, items, catalog)
    expect(draft.name).toBe('Haut du corps')
    expect(draft.exercises).toHaveLength(3)
    expect(draft.exercises[0]!.supersetId).toBe(1)
    expect(draft.exercises[1]!.supersetId).toBe(1)
    expect(draft.exercises[2]!.supersetId).toBeNull()
    expect(draft.exercises[0]!.sets[0]).toMatchObject({ isAmrap: true, restSeconds: 120, usesGlobalRest: true })
    expect(draft.exercises[2]!.sets[0]).toMatchObject({
      reps: 6,
      repsMax: 8,
      weightKg: 100,
      tempo: '3110',
      targetRpe: 8,
    })
  })

  it('bloque tant qu’un exercice inconnu n’est pas traité, puis l’ignore', () => {
    const session = parseSessionText('Zzkx wombat 3x10\nSquat 3x5')
    const items = buildReviewItems(session, catalog)
    const alerts = collectReviewAlerts(session, items)
    expect(hasBlockingAlerts(alerts)).toBe(true)

    const resolved = items.map((item) =>
      item.decision ? item : { ...item, decision: { kind: 'ignore' as const } },
    )
    expect(hasBlockingAlerts(collectReviewAlerts(session, resolved))).toBe(false)
    expect(buildImportedTemplateDraft(session, resolved, catalog).exercises).toHaveLength(1)
  })

  it('refuse explicitement une séance hors bornes', () => {
    const session = importedSessionSchema.parse({
      blocks: Array.from({ length: 41 }, () => ({
        exercises: [{ raw_name: 'Squat', sets: [{ reps: 5, weight_kg: null }] }],
      })),
    })
    expect(() => parseImportedSession(session)).toThrow(/40 au maximum/)
  })
})
