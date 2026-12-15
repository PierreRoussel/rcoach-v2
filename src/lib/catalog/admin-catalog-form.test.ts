import { describe, expect, it } from 'vitest'

import {
  adminCatalogFormFromEntry,
  emptyAdminCatalogForm,
  findPrivateCatalogExercises,
  nextCatalogSortOrder,
  toAdminCatalogError,
  toggleCatalogGoalTag,
  validateAdminCatalogForm,
  withCatalogTitle,
  type AdminCatalogFormState,
} from '@/lib/catalog/admin-catalog-form'
import type { AdminCatalogSessionTemplate } from '@/lib/graphql/operations'

const entry: AdminCatalogSessionTemplate = {
  id: 'cat-1',
  slug: 'full-body-debutant-30',
  title_fr: 'Full body débutant — 30 min',
  description_fr: null,
  level: 'debutant',
  duration_minutes: 30,
  goal_tags: ['full_body'],
  sort_order: 10,
  is_published: true,
  updated_at: '2026-12-15T10:00:00.000Z',
  source_workout_template_id: 'tpl-1',
  source_workout_template: null,
}

describe('withCatalogTitle', () => {
  it('derives the slug from the title until the admin edits it', () => {
    const form = withCatalogTitle(emptyAdminCatalogForm(20), 'Gainage express — 15 min')
    expect(form.slug).toBe('gainage-express-15-min')

    const edited = withCatalogTitle({ ...form, slug: 'gainage', slugEdited: true }, 'Autre titre')
    expect(edited.slug).toBe('gainage')
  })

  it('never changes the slug of an existing entry', () => {
    const form = withCatalogTitle(adminCatalogFormFromEntry(entry), 'Nouveau titre')
    expect(form.slug).toBe('full-body-debutant-30')
  })
})

describe('validateAdminCatalogForm', () => {
  const valid: AdminCatalogFormState = {
    ...withCatalogTitle(emptyAdminCatalogForm(20), 'Gainage express'),
    durationMinutes: '15',
    goalTags: ['seche'],
    sourceTemplateId: 'tpl-9',
  }

  it('builds mutation variables from a valid form', () => {
    expect(validateAdminCatalogForm(valid, [])).toEqual({
      ok: true,
      variables: {
        slug: 'gainage-express',
        titleFr: 'Gainage express',
        descriptionFr: null,
        level: 'debutant',
        durationMinutes: 15,
        goalTags: ['seche'],
        sortOrder: 20,
        isPublished: true,
        sourceTemplateId: 'tpl-9',
      },
    })
  })

  it('rejects missing title, bad slug, duplicate slug, missing source and bad duration', () => {
    const errorOf = (form: AdminCatalogFormState, slugs: string[] = []) => {
      const result = validateAdminCatalogForm(form, slugs)
      return result.ok ? null : result.error
    }
    expect(errorOf({ ...valid, title: ' ' })).toMatch(/titre/)
    expect(errorOf({ ...valid, slug: 'Gainage Express' })).toMatch(/Slug invalide/)
    expect(errorOf(valid, ['gainage-express'])).toMatch(/déjà utilisé/)
    expect(errorOf({ ...valid, sourceTemplateId: null })).toMatch(/modèle de séance/)
    expect(errorOf({ ...valid, durationMinutes: '0' })).toMatch(/durée/)
  })

  it('allows editing an existing entry without a new source', () => {
    const result = validateAdminCatalogForm(adminCatalogFormFromEntry(entry), ['full-body-debutant-30'])
    expect(result.ok && result.variables.sourceTemplateId).toBeNull()
  })
})

describe('helpers', () => {
  it('computes the next sort order after the highest one', () => {
    expect(nextCatalogSortOrder([{ sort_order: 10 }, { sort_order: 25 }])).toBe(30)
    expect(nextCatalogSortOrder([])).toBe(10)
  })

  it('toggles goal tags', () => {
    expect(toggleCatalogGoalTag(['force'], 'cardio')).toEqual(['force', 'cardio'])
    expect(toggleCatalogGoalTag(['force', 'cardio'], 'force')).toEqual(['cardio'])
  })

  it('lists private exercises by French name', () => {
    expect(
      findPrivateCatalogExercises([
        { exercise: { name: 'Squat', is_public: true } },
        { exercise: { name: 'My move', name_fr: 'Mon mouvement', is_public: false } },
        { exercise: null },
      ]),
    ).toEqual(['Mon mouvement'])
  })

  it('maps SQL error codes to French messages', () => {
    expect(toAdminCatalogError(new Error('admin_only')).message).toMatch(/administrateurs/)
    expect(toAdminCatalogError(new Error('catalog_private_exercise')).message).toMatch(/exercices personnels/)
    expect(toAdminCatalogError(new Error('database query error')).message).toMatch(/refusé par le serveur/)
  })
})
