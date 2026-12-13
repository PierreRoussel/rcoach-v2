import { describe, expect, it } from 'vitest'

import type { CoachPrescription } from '@/lib/coach/prescription-types'
import {
  buildSessionPdfExerciseRows,
  buildSessionPdfFilename,
} from '@/lib/coach/session-pdf-layout'

const prescription: CoachPrescription = {
  id: 'rx-1',
  coach_id: 'c1',
  title: 'Séance test',
  athlete: { id: 'a1', display_name: 'Léo Martin' },
  coach: { id: 'c1', display_name: 'Coach Pi' },
  coach_prescription_exercises: [
    {
      sort_order: 0,
      exercise_id: 'ex-1',
      exercise: { id: 'ex-1', name: 'Row', name_fr: 'Tirage' },
      coach_comment: 'Tirer les coudes',
      coach_prescription_sets: [
        {
          set_index: 0,
          rest_seconds: 60,
          set_type: 'normal',
          reps: 10,
          weight_kg: 40,
          target_rpe: 8,
        },
      ],
    },
  ],
}

describe('session-pdf-layout', () => {
  it('ordonne les lignes exercice pour le PDF', () => {
    const rows = buildSessionPdfExerciseRows(prescription)
    expect(rows[0]?.name).toContain('Tirage')
    expect(rows[0]?.targetRpeLines[0]).toMatch(/RPE cible/)
    expect(rows[0]?.coachComment).toBe('Tirer les coudes')
  })

  it('génère un nom de fichier FR safe', () => {
    const name = buildSessionPdfFilename(prescription, new Date('2026-12-13T12:00:00Z'))
    expect(name).toMatch(/leo-martin-2026-12-13\.pdf/)
  })
})