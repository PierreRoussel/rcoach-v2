import { describe, expect, it } from 'vitest'

import {
  buildExerciseChangeSql,
  diffExerciseFork,
  findUserFork,
  resolveUserExerciseCatalog,
} from '@/lib/workout/exercise-forks'

const ME = 'user-me'
const OTHER = 'user-other'

const base = { id: 'base', name: 'Seated squat', name_fr: 'Squat assis', is_public: true, created_by: null }
const otherBase = { id: 'b2', name: 'Bench press', is_public: true, created_by: null }
const myFork = { id: 'fork', name: 'Squat', name_fr: 'Squat', is_public: false, created_by: ME, forked_from_id: 'base', fork_status: 'pending' }
const othersFork = { id: 'fork2', name: 'Sq', is_public: false, created_by: OTHER, forked_from_id: 'base', fork_status: 'pending' }
const mergedFork = { id: 'fork3', name: 'Squat', is_public: false, created_by: ME, forked_from_id: 'b2', fork_status: 'approved' }

describe('resolveUserExerciseCatalog', () => {
  it("remplace l'exercice de base par la copie active de l'utilisateur", () => {
    const ids = resolveUserExerciseCatalog([base, otherBase, myFork, othersFork], ME).map((e) => e.id)
    expect(ids).toEqual(['b2', 'fork'])
  })

  it('masque les copies fusionnées et garde la base', () => {
    const ids = resolveUserExerciseCatalog([base, otherBase, mergedFork], ME).map((e) => e.id)
    expect(ids).toEqual(['base', 'b2'])
  })

  it("une copie refusée reste la version de l'utilisateur", () => {
    const rejected = { ...myFork, fork_status: 'rejected' }
    expect(resolveUserExerciseCatalog([base, rejected], ME).map((e) => e.id)).toEqual(['fork'])
  })

  it("ne montre pas les copies d'autres utilisateurs (vue admin)", () => {
    expect(resolveUserExerciseCatalog([base, othersFork], ME).map((e) => e.id)).toEqual(['base'])
  })
})

describe('findUserFork', () => {
  it("retrouve la copie active de l'utilisateur", () => {
    expect(findUserFork([base, myFork, othersFork], 'base', ME)?.id).toBe('fork')
    expect(findUserFork([base, mergedFork], 'b2', ME)).toBeNull()
    expect(findUserFork([base, myFork], 'base', null)).toBeNull()
  })
})

describe('diffExerciseFork', () => {
  it('liste uniquement les champs modifiés, avec libellés', () => {
    const diff = diffExerciseFork(
      { name: 'Seated squat', name_fr: 'Squat assis', muscle_group: 'legs', secondary_muscle_groups: ['glutes'], equipment: 'barbell', tracking_mode: 'auto' },
      { name: 'Seated squat', name_fr: 'Squat', muscle_group: 'legs', secondary_muscle_groups: ['glutes', 'abs'], equipment: 'barbell', tracking_mode: null },
    )
    expect(diff.map((d) => d.field)).toEqual(['name_fr', 'secondary_muscle_groups'])
    expect(diff[0]).toMatchObject({ before: 'Squat assis', after: 'Squat' })
  })

  it("ignore l'ordre des muscles secondaires et les espaces", () => {
    expect(
      diffExerciseFork(
        { name: 'A', name_fr: ' A ', secondary_muscle_groups: ['abs', 'glutes'] },
        { name: 'A', name_fr: 'A', secondary_muscle_groups: ['glutes', 'abs'] },
      ),
    ).toEqual([])
  })
})

describe('buildExerciseChangeSql', () => {
  it('produit un UPDATE rejouable et échappe les apostrophes', () => {
    const sql = buildExerciseChangeSql('base', {
      name: "Farmer's walk",
      name_fr: null,
      muscle_group: 'full_body',
      secondary_muscle_groups: ['back'],
      equipment: 'dumbbell',
      tracking_mode: 'auto',
    })
    expect(sql).toContain("name = 'Farmer''s walk',")
    expect(sql).toContain('name_fr = NULL,')
    expect(sql).toContain("secondary_muscle_groups = ARRAY['back']::text[],")
    expect(sql).toContain("WHERE id = 'base';")
  })
})

describe('description et illustration', () => {
  it('sont comparées comme les autres champs', () => {
    const diff = diffExerciseFork(
      { name: 'Squat', description_fr: 'Ancienne', demo_poster_file_id: null },
      { name: 'Squat', description_fr: '  Nouvelle  ', demo_poster_file_id: 'f1' },
    )
    expect(diff.map((entry) => [entry.field, entry.after])).toEqual([
      ['description_fr', 'Nouvelle'],
      ['demo_poster_file_id', 'Image personnalisée'],
    ])
  })

  it('figurent dans le SQL rejouable', () => {
    const sql = buildExerciseChangeSql('base', { name: 'Squat', description_fr: "Dos droit, l'œil devant", demo_poster_file_id: 'f1' })
    expect(sql).toContain("description_fr = 'Dos droit, l''œil devant',")
    expect(sql).toContain("demo_poster_file_id = 'f1'::uuid,")
  })
})
