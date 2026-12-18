import { describe, expect, it } from 'vitest'

import fs from 'node:fs'
import path from 'node:path'

import {
  buildExerciseGroupSeoMeta,
  buildExerciseSeoMeta,
  exerciseCanonicalSlug,
  exerciseHowToParts,
  exerciseHowToTools,
  exerciseLeadSentence,
  exerciseReadingSlugs,
  meaningfulSentences,
  pickRelatedExercises,
} from '@/lib/seo/exercise-seo'
import { CATALOG_MUSCLE_GROUPS } from '@/lib/seo/muscle-group-slugs'
import { formatEquipmentLabel } from '@/lib/workout/exercise-labels'
import type { PublicExerciseCatalogItem } from '@/lib/seo/public-exercise-catalog'

function item(overrides: Partial<PublicExerciseCatalogItem>): PublicExerciseCatalogItem {
  return {
    id: 'aaaaaaaa-0000-0000-0000-000000000000',
    name: 'Hip Thrust',
    nameFr: 'Pont fessier',
    muscleGroup: 'glutes',
    equipment: 'barbell',
    descriptionFr: null,
    coachingCues: null,
    demoFileId: null,
    demoPosterFileId: null,
    contentStatus: 'partial',
    catalogSlug: 'pont-fessier',
    ...overrides,
  }
}

describe('exerciseCanonicalSlug', () => {
  it('points a suffixed homonym to the base slug', () => {
    expect(exerciseCanonicalSlug(item({ catalogSlug: 'pont-fessier-555e775e' }), 'pont-fessier-555e775e')).toBe(
      'pont-fessier',
    )
  })

  it('keeps the current slug of the base page and of a resolved legacy URL', () => {
    expect(exerciseCanonicalSlug(item({}), 'pont-fessier')).toBe('pont-fessier')
    expect(exerciseCanonicalSlug(item({}), 'hip-thrust')).toBe('pont-fessier')
  })

  it('does not treat a longer distinct name as a homonym', () => {
    expect(
      exerciseCanonicalSlug(item({ nameFr: 'Pont fessier', catalogSlug: 'pont-fessier-unilateral' }), 'x'),
    ).toBe('pont-fessier-unilateral')
  })
})

describe('buildExerciseSeoMeta', () => {
  const coaching = {
    summary: 'Extension de hanche chargée qui isole les fessiers. Idéal en fin de séance.',
    setup: 'Haut du dos sur un banc.',
    execution: 'Pousser les hanches vers le plafond.',
    mistakes: ['Cambrer le bas du dos'],
  }

  it('announces only the content the page really has, under 60 characters with the suffix', () => {
    const meta = buildExerciseSeoMeta({
      name: 'Pont fessier',
      groupLabel: 'Fessiers',
      equipmentLabel: 'Barre',
      descriptionFr: null,
      coaching,
    })

    expect(meta.title).toBe('Pont fessier : exécution et erreurs à éviter')
    expect(`${meta.title} — RCoach`.length).toBeLessThanOrEqual(60)
    expect(meta.description).toBe(
      'Pont fessier (fessiers, barre) : Extension de hanche chargée qui isole les fessiers. Idéal en fin de séance. Haut du dos sur un banc.',
    )
    expect(meta.description.length).toBeLessThanOrEqual(160)
    expect(meta.indexable).toBe(true)

    expect(
      buildExerciseSeoMeta({
        name: 'Pont fessier',
        groupLabel: 'Fessiers',
        equipmentLabel: null,
        descriptionFr: null,
        coaching: { execution: 'Pousser.' },
      }).title,
    ).toBe('Pont fessier : bien l’exécuter')
  })

  it('falls back to a shorter title for long names', () => {
    const meta = buildExerciseSeoMeta({
      name: 'Auto-massage de la bandelette ilio-tibiale au rouleau',
      groupLabel: 'Jambes',
      equipmentLabel: 'Élastique',
      descriptionFr: null,
      coaching,
    })
    expect(meta.title.length).toBeLessThanOrEqual(51)
  })

  it('prefers a long enough editorial description and caps it at 160 characters', () => {
    const long = `${'Description éditoriale détaillée. '.repeat(8)}`.trim()
    const meta = buildExerciseSeoMeta({
      name: 'Squat',
      groupLabel: 'Jambes',
      equipmentLabel: 'Barre',
      descriptionFr: long,
      coaching: null,
    })
    expect(meta.description.length).toBeLessThanOrEqual(160)
    expect(meta.description.startsWith('Description éditoriale détaillée.')).toBe(true)
    expect(meta.description.endsWith('…')).toBe(true)
  })

  it('marks a sheet without description nor coaching as not indexable', () => {
    const meta = buildExerciseSeoMeta({
      name: 'Squat',
      groupLabel: 'Jambes',
      equipmentLabel: 'Barre',
      descriptionFr: null,
      coaching: null,
    })
    expect(meta.indexable).toBe(false)
    expect(meta.title).toBe('Squat (jambes)')
    expect(meta.description).toBe('Fiche exercice Squat (jambes, barre) dans le catalogue RCoach.')
  })
})

describe('pickRelatedExercises', () => {
  const current = item({ id: '1', equipment: 'barbell' })
  const group = [
    current,
    item({ id: '2', nameFr: 'Pont fessier', catalogSlug: 'pont-fessier-22222222' }),
    item({ id: '3', nameFr: 'Kickback', catalogSlug: 'kickback', equipment: 'cable' }),
    item({ id: '4', nameFr: 'Hip thrust barre', catalogSlug: 'hip-thrust-barre', equipment: 'barbell' }),
    item({ id: '5', nameFr: 'Abduction', catalogSlug: 'abduction', equipment: 'machine' }),
  ]

  it('excludes the sheet and its homonyms, same equipment first', () => {
    expect(pickRelatedExercises(current, group).map((entry) => entry.id)).toEqual(['4', '3', '5'])
    expect(pickRelatedExercises(current, group, 1).map((entry) => entry.id)).toEqual(['4'])
  })

  it('puts variants (shared name words) before other exercises', () => {
    const rowing = item({ id: 'r1', name: 'Barbell Row', nameFr: 'Rowing barre en pronation', muscleGroup: 'back', catalogSlug: 'rowing-barre-en-pronation' })
    const back = [
      rowing,
      item({ id: 'b1', name: 'Close Grip Bench', nameFr: 'Développé couché serré', muscleGroup: 'back', catalogSlug: 'developpe-couche-serre' }),
      item({ id: 'b2', name: 'Pulldown', nameFr: 'Tirage vertical', muscleGroup: 'back', equipment: 'cable', catalogSlug: 'tirage-vertical' }),
      item({ id: 'b3', name: 'Dumbbell Row', nameFr: 'Rowing haltère', muscleGroup: 'back', equipment: 'dumbbell', catalogSlug: 'rowing-haltere' }),
      item({ id: 'b4', name: 'Underhand Row', nameFr: 'Rowing barre en supination', muscleGroup: 'back', catalogSlug: 'rowing-barre-en-supination' }),
    ]
    expect(pickRelatedExercises(rowing, back).map((entry) => entry.id)).toEqual(['b4', 'b3', 'b1', 'b2'])
  })
})

describe('meaningfulSentences', () => {
  it('drops inline headings and one-word sentences of the catalog text', () => {
    expect(
      meaningfulSentences(
        'Exécution. Position de départ : tenez la barre bras tendus vers le sol. Allongez-vous. Gardez le dos plat',
      ),
    ).toEqual(['Tenez la barre bras tendus vers le sol.', 'Gardez le dos plat.'])
    expect(meaningfulSentences('Position de départ :.')).toEqual([])
    expect(meaningfulSentences(null)).toEqual([])
  })

  it('keeps a sentence whose colon is not a short heading', () => {
    expect(meaningfulSentences('Haut du dos sur un banc : pieds à plat au sol.')).toEqual([
      'Haut du dos sur un banc : pieds à plat au sol.',
    ])
  })
})

describe('buildExerciseSeoMeta — weak summaries', () => {
  it('skips a heading-only summary and uses setup and execution instead', () => {
    const meta = buildExerciseSeoMeta({
      name: 'Rowing barre en pronation',
      groupLabel: 'Dos',
      equipmentLabel: 'Barre',
      descriptionFr: null,
      coaching: {
        summary: 'Exécution.',
        setup: 'Buste penché à environ 45°, dos plat, barre en prise pronation bras tendus.',
        execution: 'Tirez la barre vers le bas du ventre en serrant les omoplates, puis redescendez lentement.',
      },
    })
    expect(meta.description).toBe(
      'Rowing barre en pronation (dos, barre) : Buste penché à environ 45°, dos plat, barre en prise pronation bras tendus.',
    )
    expect(meta.description.length).toBeGreaterThanOrEqual(70)
  })
})

describe('exerciseLeadSentence', () => {
  it('states the group and the equipment from the catalog', () => {
    expect(exerciseLeadSentence({ name: 'Développé militaire', muscleGroup: 'shoulders', equipment: 'barbell' })).toBe(
      'Développé militaire : exercice de musculation pour les épaules, réalisé à la barre.',
    )
    expect(exerciseLeadSentence({ name: 'Burpees', muscleGroup: 'full_body', equipment: 'bodyweight' })).toBe(
      'Burpees : exercice de musculation qui sollicite le corps entier, réalisé au poids du corps.',
    )
    expect(exerciseLeadSentence({ name: 'Rameur', muscleGroup: 'cardio', equipment: 'other' })).toBe(
      'Rameur : exercice de cardio.',
    )
  })
})

describe('exerciseHowToParts', () => {
  it('keeps setup and execution as steps and cues as tips', () => {
    expect(
      exerciseHowToParts({ setup: 'Dos plat.', execution: 'Tirez.', cues: ['Coudes serrés', ' '] }),
    ).toEqual({
      steps: [
        { name: 'Mise en place', text: 'Dos plat.' },
        { name: 'Exécution', text: 'Tirez.' },
      ],
      tips: ['Coudes serrés'],
    })
  })

  it('returns null without a real step, or with a single element', () => {
    expect(exerciseHowToParts({ cues: ['A', 'B'] })).toBeNull()
    expect(exerciseHowToParts({ execution: 'Tirez.' })).toBeNull()
    expect(exerciseHowToParts(null)).toBeNull()
  })

  it('lists the equipment as a tool, never the bodyweight', () => {
    expect(exerciseHowToTools('Haltères', 'dumbbell')).toEqual(['Haltères'])
    expect(exerciseHowToTools('Poids du corps', 'bodyweight')).toEqual([])
    expect(exerciseHowToTools(null, null)).toEqual([])
  })
})

describe('exerciseReadingSlugs', () => {
  it('points to blog articles that exist', () => {
    const blogDir = path.resolve(__dirname, '../../content/blog')
    for (const group of CATALOG_MUSCLE_GROUPS) {
      for (const slug of exerciseReadingSlugs(group)) {
        expect(fs.existsSync(path.join(blogDir, `${slug}.mdx`)), slug).toBe(true)
      }
    }
  })
})

describe('buildExerciseGroupSeoMeta', () => {
  it('counts the sheets and names the main equipment', () => {
    const meta = buildExerciseGroupSeoMeta({
      muscleGroup: 'shoulders',
      label: 'Épaules',
      exercises: [
        { equipment: 'dumbbell' },
        { equipment: 'dumbbell' },
        { equipment: 'cable' },
        { equipment: 'other' },
      ],
      equipmentLabel: formatEquipmentLabel,
    })
    expect(meta.title).toBe('Exercices pour les épaules : 4 fiches expliquées')
    expect(`${meta.title} — RCoach`.length).toBeLessThanOrEqual(60)
    expect(meta.description).toBe(
      '4 exercices pour les épaules (haltères, poulie…) : une fiche par mouvement avec consignes d’exécution, gratuite et en français.',
    )
  })

  it('announces the real count of a group larger than one catalog page', () => {
    for (const [muscleGroup, label, count, target] of [
      ['back', 'Dos', 146, 'le dos'],
      ['shoulders', 'Épaules', 153, 'les épaules'],
      ['legs', 'Jambes', 179, 'les jambes'],
    ] as const) {
      const meta = buildExerciseGroupSeoMeta({
        muscleGroup,
        label,
        exercises: Array.from({ length: count }, () => ({ equipment: 'barbell' })),
        equipmentLabel: formatEquipmentLabel,
      })
      expect(meta.title).toBe(`Exercices pour ${target} : ${count} fiches expliquées`)
      expect(`${meta.title} — RCoach`.length).toBeLessThanOrEqual(60)
      expect(meta.description.startsWith(`${count} exercices pour ${target}`)).toBe(true)
    }
  })

  it('keeps the title short for long group names and handles an empty group', () => {
    const meta = buildExerciseGroupSeoMeta({
      muscleGroup: 'abs',
      label: 'Abdos',
      exercises: Array.from({ length: 120 }, () => ({ equipment: 'bodyweight' })),
      equipmentLabel: formatEquipmentLabel,
    })
    expect(meta.title.length).toBeLessThanOrEqual(51)
    expect(
      buildExerciseGroupSeoMeta({ muscleGroup: 'cardio', label: 'Cardio', exercises: [], equipmentLabel: formatEquipmentLabel })
        .description,
    ).toContain('fiches RCoach')
  })
})
