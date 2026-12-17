import { describe, expect, it } from 'vitest'

import { validateExerciseIllustrationFile } from '@/lib/storage/upload-exercise-illustration'

describe('validateExerciseIllustrationFile', () => {
  it('accepte une image raisonnable', () => {
    expect(validateExerciseIllustrationFile({ type: 'image/png', size: 200_000 })).toBeNull()
  })
  it('refuse les autres fichiers et les images trop lourdes', () => {
    expect(validateExerciseIllustrationFile({ type: 'application/pdf', size: 10 })).toMatch(/image/)
    expect(validateExerciseIllustrationFile({ type: 'image/jpeg', size: 20 * 1024 * 1024 })).toMatch(/lourde/)
  })
})
