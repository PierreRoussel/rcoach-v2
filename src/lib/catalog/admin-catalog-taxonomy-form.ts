import type {
  CatalogCategoryRow,
  CatalogCollectionRow,
  CatalogSessionTemplateV2Fields,
} from '@/lib/graphql/operations'
import { slugifyFr } from '@/lib/seo/slugify-fr'

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i

export const CATALOG_COLOR_PRESETS = [
  { value: '#a34b26', label: 'Flamme' },
  { value: '#4a3a22', label: 'Obsidienne or' },
  { value: '#397059', label: 'Sauge' },
  { value: '#3b6899', label: 'Bleu' },
  { value: '#a24955', label: 'Framboise' },
  { value: '#8c5b12', label: 'Ambre' },
  { value: '#1e232c', label: 'Nuit' },
]

type Result<T> = { ok: true; value: T } | { ok: false; error: string }

function checkSlug(slug: string, isNew: boolean, existing: string[]): string | null {
  if (!SLUG_PATTERN.test(slug) || slug.length > 60) {
    return 'Identifiant invalide : minuscules, chiffres et tirets (ex. poids-du-corps).'
  }
  if (isNew && existing.includes(slug)) {
    return `L'identifiant « ${slug} » existe déjà.`
  }
  return null
}

function parseSortOrder(value: string): number | null {
  const parsed = Number(value || 0)
  return Number.isInteger(parsed) ? parsed : null
}

/* ---------------------------------- Catégories ---------------------------------- */

export type CategoryFormState = {
  isNew: boolean
  slug: string
  slugEdited: boolean
  title: string
  subtitle: string
  emoji: string
  color: string
  bannerFileId: string | null
  isPublished: boolean
  sortOrder: string
}

export function emptyCategoryForm(sortOrder: number): CategoryFormState {
  return {
    isNew: true,
    slug: '',
    slugEdited: false,
    title: '',
    subtitle: '',
    emoji: '',
    color: CATALOG_COLOR_PRESETS[0].value,
    bannerFileId: null,
    isPublished: true,
    sortOrder: String(sortOrder),
  }
}

export function categoryFormFromRow(row: CatalogCategoryRow): CategoryFormState {
  return {
    isNew: false,
    slug: row.slug,
    slugEdited: true,
    title: row.title_fr,
    subtitle: row.subtitle_fr ?? '',
    emoji: row.emoji ?? '',
    color: row.color,
    bannerFileId: row.banner_file_id,
    isPublished: row.is_published,
    sortOrder: String(row.sort_order),
  }
}

/** Le slug suit le titre tant qu'il n'a pas été saisi à la main (création). */
export function withTitle<T extends { isNew: boolean; slugEdited: boolean; slug: string; title: string }>(
  form: T,
  title: string,
): T {
  return { ...form, title, slug: form.isNew && !form.slugEdited ? slugifyFr(title) : form.slug }
}

export function validateCategoryForm(
  form: CategoryFormState,
  existingSlugs: string[],
): Result<Omit<CatalogCategoryRow, never>> {
  const title = form.title.trim()
  if (!title) return { ok: false, error: 'Le nom de la catégorie est obligatoire.' }
  const slug = form.slug.trim()
  const slugError = checkSlug(slug, form.isNew, existingSlugs)
  if (slugError) return { ok: false, error: slugError }
  if (!COLOR_PATTERN.test(form.color)) return { ok: false, error: 'Couleur invalide (format #RRGGBB).' }
  const sortOrder = parseSortOrder(form.sortOrder)
  if (sortOrder == null) return { ok: false, error: "L'ordre doit être un nombre entier." }

  return {
    ok: true,
    value: {
      slug,
      title_fr: title,
      subtitle_fr: form.subtitle.trim() || null,
      emoji: form.emoji.trim() || null,
      color: form.color.toLowerCase(),
      banner_file_id: form.bannerFileId,
      is_published: form.isPublished,
      sort_order: sortOrder,
    },
  }
}

/* ---------------------------------- Collections ---------------------------------- */

export type CollectionFormState = {
  isNew: boolean
  slug: string
  slugEdited: boolean
  title: string
  subtitle: string
  kicker: string
  ctaLabel: string
  color: string
  bannerFileId: string | null
  /** Dates `YYYY-MM-DD` (champ date), vides = sans limite. */
  startsOn: string
  endsOn: string
  isPublished: boolean
  sortOrder: string
  templateSlugs: string[]
}

export function emptyCollectionForm(sortOrder: number): CollectionFormState {
  return {
    isNew: true,
    slug: '',
    slugEdited: false,
    title: '',
    subtitle: '',
    kicker: '',
    ctaLabel: '',
    color: CATALOG_COLOR_PRESETS[0].value,
    bannerFileId: null,
    startsOn: '',
    endsOn: '',
    isPublished: false,
    sortOrder: String(sortOrder),
    templateSlugs: [],
  }
}

export function collectionFormFromRow(row: CatalogCollectionRow): CollectionFormState {
  return {
    isNew: false,
    slug: row.slug,
    slugEdited: true,
    title: row.title_fr,
    subtitle: row.subtitle_fr ?? '',
    kicker: row.kicker_fr ?? '',
    ctaLabel: row.cta_label_fr ?? '',
    color: row.color,
    bannerFileId: row.banner_file_id,
    startsOn: row.starts_at ? row.starts_at.slice(0, 10) : '',
    endsOn: displayEndDay(row.ends_at),
    isPublished: row.is_published,
    sortOrder: String(row.sort_order),
    templateSlugs: [...row.items].sort((a, b) => a.sort_order - b.sort_order).map((item) => item.template_slug),
  }
}

/** Déplace une séance dans la collection (ordre d'affichage du carrousel). */
export function moveSlug(slugs: string[], slug: string, offset: -1 | 1): string[] {
  const index = slugs.indexOf(slug)
  const target = index + offset
  if (index < 0 || target < 0 || target >= slugs.length) return slugs
  const next = [...slugs]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

export type CollectionSaveVariables = {
  slug: string
  object: Omit<CatalogCollectionRow, 'items'>
  items: Array<{ collection_slug: string; template_slug: string; sort_order: number }>
}

export function validateCollectionForm(
  form: CollectionFormState,
  existingSlugs: string[],
): Result<CollectionSaveVariables> {
  const title = form.title.trim()
  if (!title) return { ok: false, error: 'Le titre de la collection est obligatoire.' }
  const slug = form.slug.trim()
  const slugError = checkSlug(slug, form.isNew, existingSlugs)
  if (slugError) return { ok: false, error: slugError }
  if (!COLOR_PATTERN.test(form.color)) return { ok: false, error: 'Couleur invalide (format #RRGGBB).' }
  const sortOrder = parseSortOrder(form.sortOrder)
  if (sortOrder == null) return { ok: false, error: "L'ordre doit être un nombre entier." }
  if (form.startsOn && form.endsOn && form.endsOn <= form.startsOn) {
    return { ok: false, error: 'La date de fin doit être après la date de début.' }
  }
  if (form.isPublished && form.templateSlugs.length === 0) {
    return { ok: false, error: 'Ajoutez au moins une séance avant de publier la collection.' }
  }

  return {
    ok: true,
    value: {
      slug,
      object: {
        slug,
        title_fr: title,
        subtitle_fr: form.subtitle.trim() || null,
        kicker_fr: form.kicker.trim() || null,
        cta_label_fr: form.ctaLabel.trim() || null,
        color: form.color.toLowerCase(),
        banner_file_id: form.bannerFileId,
        // Début inclus à minuit, fin exclue au lendemain minuit (heure de Paris ≈ UTC+1).
        starts_at: form.startsOn ? `${form.startsOn}T00:00:00+01:00` : null,
        ends_at: form.endsOn ? `${addOneDay(form.endsOn)}T00:00:00+01:00` : null,
        is_published: form.isPublished,
        sort_order: sortOrder,
      },
      items: form.templateSlugs.map((templateSlug, index) => ({
        collection_slug: slug,
        template_slug: templateSlug,
        sort_order: index,
      })),
    },
  }
}

function addOneDay(day: string): string {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

/** La date de fin stockée est exclusive : on réaffiche le dernier jour inclus. */
export function displayEndDay(endsAt: string | null): string {
  if (!endsAt) return ''
  const date = new Date(endsAt)
  date.setUTCHours(date.getUTCHours() - 12)
  return date.toISOString().slice(0, 10)
}

/* --------------------------- Présentation d'une séance --------------------------- */

export type PresentationFormState = {
  categorySlug: string | null
  tagline: string
  equipment: string[]
  focusArea: string | null
  coverFileId: string | null
  isFeatured: boolean
  isPremium: boolean
}

type PresentationFields = Omit<CatalogSessionTemplateV2Fields, 'published_at'>

export function emptyPresentationForm(): PresentationFormState {
  return { categorySlug: null, tagline: '', equipment: [], focusArea: null, coverFileId: null, isFeatured: false, isPremium: false }
}

export function presentationFormFromRow(row: Partial<PresentationFields> | null | undefined): PresentationFormState {
  return {
    categorySlug: row?.category_slug ?? null,
    tagline: row?.tagline_fr ?? '',
    equipment: [...(row?.equipment ?? [])],
    focusArea: row?.focus_area ?? null,
    coverFileId: row?.cover_file_id ?? null,
    isFeatured: row?.is_featured ?? false,
    isPremium: row?.is_premium ?? false,
  }
}

export function validatePresentationForm(form: PresentationFormState): Result<PresentationFields> {
  const tagline = form.tagline.trim()
  if (tagline.length > 80) {
    return { ok: false, error: "L'accroche fait 80 caractères maximum." }
  }
  // « Aucun matériel » est exclusif.
  const equipment = form.equipment.includes('aucun') ? ['aucun'] : form.equipment
  return {
    ok: true,
    value: {
      category_slug: form.categorySlug,
      tagline_fr: tagline || null,
      equipment,
      focus_area: form.focusArea,
      cover_file_id: form.coverFileId,
      is_featured: form.isFeatured,
      is_premium: form.isPremium,
    },
  }
}
