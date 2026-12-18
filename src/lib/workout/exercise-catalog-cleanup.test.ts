import { describe, expect, it } from 'vitest'

import {
  cleanCatalogNames,
  cleanupFamilyKey,
  newVisibleHomonyms,
  planCatalogRedirects,
  planExerciseNameCleanup,
  planTrackingFreezes,
  type CatalogSlugRow,
  type CleanupEntry,
  type CleanupSourceRow,
} from '@/lib/workout/exercise-catalog-cleanup'

function row(name: string, nameFr: string | null, extra: Partial<CleanupSourceRow> = {}): CleanupSourceRow {
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name,
    name_fr: nameFr,
    equipment: 'other',
    created_at: '2025-01-01T00:00:00Z',
    demo_file_id: null,
    has_cues: false,
    has_desc_fr: false,
    has_desc_en: false,
    wger_exercise_id: null,
    ...extra,
  }
}

describe('cleanCatalogNames', () => {
  it('retire le jeton des deux langues', () => {
    expect(cleanCatalogNames({ name: 'Bicep Curl (Dumbbell)', name_fr: 'Curl biceps (Haltères)' })).toEqual({
      name: 'Bicep Curl',
      nameFr: 'Curl biceps',
    })
  })

  it('laisse Smith machine et trap bar, que la colonne équipement ne sait pas dire', () => {
    expect(cleanCatalogNames({ name: 'Smith machine squat', name_fr: 'Squat à la machine Smith' })).toEqual({
      name: 'Smith machine squat',
      nameFr: 'Squat à la machine Smith',
    })
    expect(cleanCatalogNames({ name: 'Trap Bar Squat', name_fr: null }).name).toBe('Trap Bar Squat')
  })

  it('applique une correction manuelle, nom FR null compris', () => {
    expect(
      cleanCatalogNames({ name: 'Rowing (Machine)', name_fr: 'Rameur' }, { name: 'Rowing Machine', nameFr: null }),
    ).toEqual({ name: 'Rowing Machine', nameFr: null })
  })
})

describe('cleanupFamilyKey', () => {
  it('ignore casse, accents, ponctuation et pluriel', () => {
    expect(cleanupFamilyKey('Hammer Curls')).toBe(cleanupFamilyKey('hammer curl'))
    expect(cleanupFamilyKey('Back extensión')).toBe(cleanupFamilyKey('Back Extension'))
    expect(cleanupFamilyKey('Push-Up')).toBe(cleanupFamilyKey('Push Up'))
    expect(cleanupFamilyKey('Front Squat')).not.toBe(cleanupFamilyKey('Squat'))
  })
})

describe('planExerciseNameCleanup', () => {
  it('renomme une fiche seule sans la fusionner', () => {
    expect(planExerciseNameCleanup([row('Arnold Press (Dumbbell)', 'Développé Arnold (Haltères)')])).toEqual([
      {
        oldName: 'Arnold Press (Dumbbell)',
        newName: 'Arnold Press',
        newNameFr: 'Développé Arnold',
        equipment: null,
        trackingMode: null,
        mergeInto: null,
      },
    ])
  })

  it('ne touche pas une fiche déjà propre', () => {
    expect(planExerciseNameCleanup([row('Bench Press', 'Développé couché')])).toEqual([])
  })

  it('fusionne les variantes dans la fiche la plus riche, qui donne ses noms à la famille', () => {
    const entries = planExerciseNameCleanup([
      row('Deadlift', 'Soulevé de terre', { equipment: 'barbell', demo_file_id: 'video' }),
      row('Dumbbell Deadlift', 'Soulevé de terre aux haltères', { equipment: 'dumbbell', has_cues: true }),
      row('Kettlebell deadlifts', 'Soulevé de terre à la kettlebell', { equipment: 'kettlebell' }),
    ])
    expect(entries).toEqual([
      { oldName: 'Dumbbell Deadlift', newName: 'Deadlift', newNameFr: 'Soulevé de terre', equipment: null, trackingMode: null, mergeInto: 'Deadlift' },
      { oldName: 'Kettlebell deadlifts', newName: 'Deadlift', newNameFr: 'Soulevé de terre', equipment: null, trackingMode: null, mergeInto: 'Deadlift' },
    ])
  })

  it('départage à contenu égal : fiche wger, puis la plus ancienne', () => {
    const entries = planExerciseNameCleanup([
      row('Squat (Barbell)', 'Squat (Barre)', { created_at: '2025-01-01T00:00:00Z' }),
      row('Dumbbell Squat', 'Squat aux haltères', { created_at: '2025-02-01T00:00:00Z', wger_exercise_id: 12 }),
    ])
    expect(entries.find((entry) => entry.mergeInto == null)?.oldName).toBe('Dumbbell Squat')
    expect(entries.find((entry) => entry.mergeInto)?.mergeInto).toBe('Dumbbell Squat')
  })

  it("corrige l'équipement par défaut quand demandé", () => {
    const [entry] = planExerciseNameCleanup([row('Cable Curls', 'Curl à la poulie', { equipment: 'bodyweight' })], {
      'Cable Curls': { equipment: 'cable' },
    })
    expect(entry).toMatchObject({ newName: 'Curls', equipment: 'cable', mergeInto: null })
  })

  it('garde la fiche la plus utilisée avant la plus riche', () => {
    const entries = planExerciseNameCleanup([
      row('Skullcrusher Dumbbells', 'Barre au front', { has_cues: true, demo_file_id: 'video' }),
      row('Skullcrusher (Dumbbell)', 'Barre au front (Haltères)', { used: 28 }),
    ])
    expect(entries.find((entry) => entry.mergeInto)).toMatchObject({
      oldName: 'Skullcrusher Dumbbells',
      mergeInto: 'Skullcrusher (Dumbbell)',
    })
  })

  it('applique les fusions, fiches gardées et isolements demandés', () => {
    const entries = planExerciseNameCleanup(
      [
        row('Bicep Curl (Dumbbell)', 'Curl biceps (Haltères)', { used: 36 }),
        row('Cable Curls', 'Curl à la poulie', { used: 40 }),
        row('Curls (Kettlebell)', 'Curl (Kettlebell)'),
        row('Curl', 'Curl'),
      ],
      {
        'Cable Curls': { mergeInto: 'Bicep Curl (Dumbbell)' },
        'Curls (Kettlebell)': { mergeInto: 'Cable Curls' },
        'Bicep Curl (Dumbbell)': { keep: true, trackingMode: 'auto' },
        Curl: { standalone: true },
      },
    )
    expect(entries.filter((entry) => entry.mergeInto).map((entry) => [entry.oldName, entry.mergeInto])).toEqual([
      ['Cable Curls', 'Bicep Curl (Dumbbell)'],
      ['Curls (Kettlebell)', 'Bicep Curl (Dumbbell)'],
    ])
    expect(entries.find((entry) => entry.oldName === 'Bicep Curl (Dumbbell)')).toMatchObject({
      newName: 'Bicep Curl',
      trackingMode: 'auto',
    })
    expect(entries.some((entry) => entry.oldName === 'Curl')).toBe(false)
  })

  it('refuse une fusion vers une fiche inconnue', () => {
    expect(() => planExerciseNameCleanup([row('Curl', 'Curl')], { Curl: { mergeInto: 'Nope' } })).toThrow(/Nope/)
  })
})

describe('planCatalogRedirects', () => {
  const slugRow = (name: string, nameFr: string, group = 'legs'): CatalogSlugRow => ({
    id: name,
    name,
    name_fr: nameFr,
    muscle_group: group,
    content_status: 'ready',
  })

  it('redirige le chemin renommé et la fiche fusionnée vers la fiche gardée', () => {
    const before = [
      slugRow('Deadlift', 'Soulevé de terre'),
      slugRow('Dumbbell Deadlift', 'Soulevé de terre aux haltères'),
      slugRow('Front Squat (Barbell)', 'Squat avant (Barre)'),
    ]
    const entries = planExerciseNameCleanup(
      before.map((item) => row(item.name, item.name_fr, { demo_file_id: item.name === 'Deadlift' ? 'video' : null })),
    )
    expect(planCatalogRedirects(before, entries)).toEqual([
      { from: '/exercices/jambes/souleve-de-terre-aux-halteres', to: '/exercices/jambes/souleve-de-terre' },
      { from: '/exercices/jambes/squat-avant-barre', to: '/exercices/jambes/squat-avant' },
    ])
  })

  it('suit le groupe musculaire corrigé dans le chemin', () => {
    const before = [slugRow('Remo alto polea alta (Barbell)', 'Tirage poulie haute en appui', 'triceps')]
    const entries = planExerciseNameCleanup([row('Remo alto polea alta (Barbell)', 'Tirage poulie haute en appui')], {
      'Remo alto polea alta (Barbell)': { name: 'Supported High Cable Row', nameFr: 'Tirage poulie haute en appui', muscleGroup: 'back' },
    })
    expect(entries[0]?.muscleGroup).toBe('back')
    expect(planCatalogRedirects(before, entries)).toEqual([
      { from: '/exercices/triceps/tirage-poulie-haute-en-appui', to: '/exercices/dos/tirage-poulie-haute-en-appui' },
    ])
  })

  it("ne redirige pas un ancien chemin qu'une autre fiche reprend", () => {
    const before = [slugRow('Lunge', 'Fente'), slugRow('Lunge (Dumbbell)', 'Fente (Haltères)')]
    const entries = planExerciseNameCleanup(
      before.map((item) => row(item.name, item.name_fr, { demo_file_id: item.name === 'Lunge (Dumbbell)' ? 'video' : null })),
    )
    // « Lunge (Dumbbell) » absorbe « Lunge » et prend /fente : ce chemin reste une page.
    expect(planCatalogRedirects(before, entries)).toEqual([
      { from: '/exercices/jambes/fente-halteres', to: '/exercices/jambes/fente' },
    ])
  })

  it('ignore les fiches non publiées', () => {
    const before = [{ ...slugRow('Arnold Press (Dumbbell)', 'Développé Arnold (Haltères)'), content_status: 'pending' }]
    const entries = planExerciseNameCleanup(before.map((item) => row(item.name, item.name_fr)))
    expect(planCatalogRedirects(before, entries)).toEqual([])
  })
})

function entry(oldName: string, newName: string, extra: Partial<CleanupEntry> = {}): CleanupEntry {
  return { oldName, newName, newNameFr: null, equipment: null, trackingMode: null, mergeInto: null, ...extra }
}

describe('planTrackingFreezes', () => {
  it('fige le suivi quand le nouveau nom change la classification', () => {
    const rows = [{ name: 'Side Plank Row', equipment: 'dumbbell', tracking_mode: null }]
    const { freezes, conflicts } = planTrackingFreezes(rows, [entry('Side Plank Row', 'Side Row')], ['', 'dumbbell'])
    expect(conflicts).toEqual([])
    expect(freezes).toEqual([
      { oldName: 'Side Plank Row', equipment: '', kind: 'timed' },
      { oldName: 'Side Plank Row', equipment: 'dumbbell', kind: 'timed' },
    ])
  })

  it('ne fige rien quand le suivi ne change pas', () => {
    const rows = [{ name: 'Bicep Curl (Dumbbell)', equipment: 'dumbbell', tracking_mode: null }]
    const { freezes } = planTrackingFreezes(rows, [entry('Bicep Curl (Dumbbell)', 'Bicep Curl')], ['', 'dumbbell'])
    expect(freezes).toEqual([])
  })

  it('une fiche fusionnée garde son suivi face au mode fixe de la fiche gardée', () => {
    const rows = [
      { name: 'Plank Pull', equipment: 'cable', tracking_mode: 'auto' },
      { name: 'Pull', equipment: 'cable', tracking_mode: 'weighted' },
    ]
    const entries = [entry('Plank Pull', 'Pull', { mergeInto: 'Pull' })]
    const { freezes, oldTracking } = planTrackingFreezes(rows, entries, ['cable'])
    expect(freezes).toEqual([{ oldName: 'Plank Pull', equipment: 'cable', kind: 'timed' }])
    expect(oldTracking.get('Plank Pull')).toBe('timed')
  })

  it('un suivi non stockable ne bloque que s’il existe sur des lignes', () => {
    const rows = [
      { name: 'Band Pull Apart', equipment: 'band', tracking_mode: null },
      { name: 'Pull Apart', equipment: 'cable', tracking_mode: 'weighted' },
    ]
    const entries = [entry('Band Pull Apart', 'Pull Apart', { mergeInto: 'Pull Apart' })]
    expect(planTrackingFreezes(rows, entries, ['band'], new Set()).conflicts).toEqual([])
    expect(planTrackingFreezes(rows, entries, ['band'], new Set(['Band Pull Apart\u0000band'])).conflicts).toHaveLength(1)
  })
})

describe('newVisibleHomonyms', () => {
  it('signale un nom affiché que le plan rend ambigu, pas un homonyme déjà là', () => {
    const rows = [
      { name: 'Curl (Dumbbell)', name_fr: 'Curl (Haltères)' },
      { name: 'Curl Machine', name_fr: 'Curl' },
      { name: 'Run', name_fr: 'Course à pied' },
      { name: 'Running', name_fr: 'Course à pied' },
    ]
    const entries = [entry('Curl (Dumbbell)', 'Curl', { newNameFr: 'Curl' })]
    expect(newVisibleHomonyms(rows, entries)).toEqual([['Curl (Dumbbell)', 'Curl Machine']])
  })

  it('une fusion ne crée pas d’homonyme', () => {
    const rows = [
      { name: 'Curl (Dumbbell)', name_fr: 'Curl (Haltères)' },
      { name: 'Curl Machine', name_fr: 'Curl' },
    ]
    const entries = [entry('Curl (Dumbbell)', 'Curl', { newNameFr: 'Curl', mergeInto: 'Curl Machine' })]
    expect(newVisibleHomonyms(rows, entries)).toEqual([])
  })
})
