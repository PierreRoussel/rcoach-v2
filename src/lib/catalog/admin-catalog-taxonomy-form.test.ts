import { describe, expect, it } from 'vitest'

import {
  collectionFormFromRow,
  displayEndDay,
  emptyCategoryForm,
  emptyCollectionForm,
  moveSlug,
  validateCategoryForm,
  validateCollectionForm,
  validatePresentationForm,
  presentationFormFromRow,
  emptyPresentationForm,
  withTitle,
} from '@/lib/catalog/admin-catalog-taxonomy-form'

describe('catégories', () => {
  it('dérive le slug du titre et valide', () => {
    const form = withTitle(emptyCategoryForm(70), 'Poids du corps')
    expect(form.slug).toBe('poids-du-corps')
    const result = validateCategoryForm({ ...form, emoji: ' 🤸 ' }, [])
    expect(result.ok && result.value).toMatchObject({ slug: 'poids-du-corps', emoji: '🤸', sort_order: 70 })
  })

  it('refuse un slug déjà pris ou une couleur invalide', () => {
    const form = withTitle(emptyCategoryForm(0), 'HIIT')
    expect(validateCategoryForm(form, ['hiit'])).toEqual({ ok: false, error: expect.stringContaining('existe déjà') })
    expect(validateCategoryForm({ ...form, color: 'rouge' }, []).ok).toBe(false)
  })
})

describe('collections', () => {
  it('construit les items ordonnés et des dates de diffusion inclusives', () => {
    const form = {
      ...withTitle(emptyCollectionForm(10), 'Brûle en 20 minutes'),
      startsOn: '2026-12-01',
      endsOn: '2026-12-31',
      isPublished: true,
      templateSlugs: ['tabata', 'gainage'],
    }
    const result = validateCollectionForm(form, [])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.slug).toBe('brule-en-20-minutes')
    expect(result.value.object.ends_at).toBe('2027-01-01T00:00:00+01:00')
    expect(result.value.items).toEqual([
      { collection_slug: 'brule-en-20-minutes', template_slug: 'tabata', sort_order: 0 },
      { collection_slug: 'brule-en-20-minutes', template_slug: 'gainage', sort_order: 1 },
    ])
    expect(displayEndDay(result.value.object.ends_at)).toBe('2026-12-31')
  })

  it('refuse de publier une collection vide ou des dates inversées', () => {
    const base = withTitle(emptyCollectionForm(0), 'Vide')
    expect(validateCollectionForm({ ...base, isPublished: true }, []).ok).toBe(false)
    expect(validateCollectionForm({ ...base, startsOn: '2026-12-10', endsOn: '2026-12-01' }, []).ok).toBe(false)
  })

  it('relit une collection existante dans l’ordre', () => {
    const form = collectionFormFromRow({
      slug: 'c',
      title_fr: 'C',
      subtitle_fr: null,
      kicker_fr: null,
      cta_label_fr: null,
      color: '#a34b26',
      banner_file_id: null,
      starts_at: null,
      ends_at: null,
      is_published: true,
      sort_order: 0,
      items: [
        { template_slug: 'b', sort_order: 1 },
        { template_slug: 'a', sort_order: 0 },
      ],
    })
    expect(form.templateSlugs).toEqual(['a', 'b'])
  })

  it('déplace une séance', () => {
    expect(moveSlug(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b'])
    expect(moveSlug(['a', 'b'], 'a', -1)).toEqual(['a', 'b'])
  })
})

describe('présentation', () => {
  it('rend « aucun matériel » exclusif et limite l’accroche', () => {
    const result = validatePresentationForm({ ...emptyPresentationForm(), equipment: ['halteres', 'aucun'] })
    expect(result.ok && result.value.equipment).toEqual(['aucun'])
    expect(validatePresentationForm({ ...emptyPresentationForm(), tagline: 'x'.repeat(81) }).ok).toBe(false)
    const premium = validatePresentationForm({ ...emptyPresentationForm(), isPremium: true })
    expect(premium.ok && premium.value.is_premium).toBe(true)
    expect(presentationFormFromRow({ is_premium: true }).isPremium).toBe(true)
    expect(emptyPresentationForm().isPremium).toBe(false)
  })
})
