import { describe, expect, it } from 'vitest'

import { sharedTemplateMeta, sharedWorkoutMeta } from '@/lib/seo/share-meta'

describe('share page meta', () => {
  it('describes a shared workout with exercise count and volume', () => {
    expect(sharedWorkoutMeta({ title: 'Push', exerciseCount: 5, volumeLabel: '8 400 kg' })).toEqual({
      title: 'Push · séance partagée',
      description: 'Séance partagée depuis RCoach : 5 exercices, volume 8 400 kg.',
    })
  })

  it('falls back to a generic title while loading or on error', () => {
    expect(sharedWorkoutMeta(null).title).toBe('Séance partagée')
    expect(sharedWorkoutMeta({ title: '  ', exerciseCount: 1 }).title).toBe('Séance partagée')
    expect(sharedWorkoutMeta({ title: 'Jambes', exerciseCount: 1 }).description).toBe(
      'Séance partagée depuis RCoach : 1 exercice.',
    )
  })

  it('describes a shared template', () => {
    expect(sharedTemplateMeta({ name: 'Full body', exerciseCount: 6 })).toEqual({
      title: 'Full body · modèle partagé',
      description: 'Modèle de séance partagé depuis RCoach : 6 exercices, à copier dans vos modèles.',
    })
    expect(sharedTemplateMeta(null).title).toBe('Modèle de séance partagé')
  })
})
