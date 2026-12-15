import { CATALOG_GOAL_LABELS, CATALOG_LEVEL_LABELS } from '@/lib/catalog/session-template-labels'
import type { CatalogSessionLevel } from '@/lib/catalog/session-template-types'
import type { AdminCatalogSessionTemplate } from '@/lib/graphql/operations'
import { getGraphqlErrorMessage } from '@/lib/graphql/schema-errors'
import { slugifyFr } from '@/lib/seo/slugify-fr'

export const CATALOG_LEVEL_OPTIONS = Object.entries(CATALOG_LEVEL_LABELS).map(([value, label]) => ({
  value: value as CatalogSessionLevel,
  label,
}))

export const CATALOG_GOAL_OPTIONS = Object.entries(CATALOG_GOAL_LABELS).map(([value, label]) => ({
  value,
  label,
}))

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

export type AdminCatalogFormState = {
  isNew: boolean
  slug: string
  /** Faux tant que l'admin n'a pas modifié le slug : il suit alors le titre. */
  slugEdited: boolean
  title: string
  description: string
  level: CatalogSessionLevel
  durationMinutes: string
  goalTags: string[]
  sortOrder: string
  isPublished: boolean
  /** Modèle perso à copier dans le catalogue (obligatoire à la création). */
  sourceTemplateId: string | null
}

export type AdminCatalogSaveVariables = {
  slug: string
  titleFr: string
  descriptionFr: string | null
  level: CatalogSessionLevel
  durationMinutes: number | null
  goalTags: string[]
  sortOrder: number
  isPublished: boolean
  sourceTemplateId: string | null
}

export function nextCatalogSortOrder(entries: Pick<AdminCatalogSessionTemplate, 'sort_order'>[]): number {
  const max = entries.reduce((highest, entry) => Math.max(highest, entry.sort_order), 0)
  return Math.floor(max / 10) * 10 + 10
}

export function emptyAdminCatalogForm(sortOrder: number): AdminCatalogFormState {
  return {
    isNew: true,
    slug: '',
    slugEdited: false,
    title: '',
    description: '',
    level: 'debutant',
    durationMinutes: '',
    goalTags: [],
    sortOrder: String(sortOrder),
    isPublished: true,
    sourceTemplateId: null,
  }
}

export function adminCatalogFormFromEntry(entry: AdminCatalogSessionTemplate): AdminCatalogFormState {
  const level = entry.level in CATALOG_LEVEL_LABELS ? (entry.level as CatalogSessionLevel) : 'debutant'
  return {
    isNew: false,
    slug: entry.slug,
    slugEdited: true,
    title: entry.title_fr,
    description: entry.description_fr ?? '',
    level,
    durationMinutes: entry.duration_minutes != null ? String(entry.duration_minutes) : '',
    goalTags: [...(entry.goal_tags ?? [])],
    sortOrder: String(entry.sort_order),
    isPublished: entry.is_published,
    sourceTemplateId: null,
  }
}

/** Titre modifié : le slug suit tant qu'il n'a pas été saisi à la main (création seulement). */
export function withCatalogTitle(form: AdminCatalogFormState, title: string): AdminCatalogFormState {
  const followTitle = form.isNew && !form.slugEdited
  return { ...form, title, slug: followTitle ? slugifyFr(title) : form.slug }
}

export function toggleCatalogGoalTag(tags: string[], tag: string): string[] {
  return tags.includes(tag) ? tags.filter((value) => value !== tag) : [...tags, tag]
}

export type AdminCatalogValidation =
  | { ok: true; variables: AdminCatalogSaveVariables }
  | { ok: false; error: string }

export function validateAdminCatalogForm(
  form: AdminCatalogFormState,
  existingSlugs: string[],
): AdminCatalogValidation {
  const title = form.title.trim()
  if (!title) {
    return { ok: false, error: 'Le titre est obligatoire.' }
  }

  const slug = form.slug.trim()
  if (!SLUG_PATTERN.test(slug) || slug.length > 80) {
    return {
      ok: false,
      error: 'Slug invalide : minuscules, chiffres et tirets uniquement (ex. full-body-30).',
    }
  }

  if (form.isNew && existingSlugs.includes(slug)) {
    return { ok: false, error: `Le slug « ${slug} » est déjà utilisé.` }
  }

  if (form.isNew && !form.sourceTemplateId) {
    return { ok: false, error: 'Choisissez le modèle de séance à publier.' }
  }

  let durationMinutes: number | null = null
  if (form.durationMinutes.trim()) {
    durationMinutes = Number(form.durationMinutes)
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 300) {
      return { ok: false, error: 'La durée doit être un nombre de minutes entre 1 et 300.' }
    }
  }

  const sortOrder = Number(form.sortOrder || 0)
  if (!Number.isInteger(sortOrder)) {
    return { ok: false, error: "L'ordre d'affichage doit être un nombre entier." }
  }

  return {
    ok: true,
    variables: {
      slug,
      titleFr: title,
      descriptionFr: form.description.trim() || null,
      level: form.level,
      durationMinutes,
      goalTags: form.goalTags,
      sortOrder,
      isPublished: form.isPublished,
      sourceTemplateId: form.sourceTemplateId,
    },
  }
}

type ExerciseVisibility = {
  exercise: { name: string; name_fr?: string | null; is_public?: boolean | null } | null
}

/** Exercices personnels (privés) : invisibles pour les autres, donc refusés au catalogue. */
export function findPrivateCatalogExercises(lines: ExerciseVisibility[]): string[] {
  return lines
    .filter((line) => line.exercise && line.exercise.is_public !== true)
    .map((line) => line.exercise!.name_fr?.trim() || line.exercise!.name)
}

const ADMIN_CATALOG_ERRORS: Array<[string, string]> = [
  ['admin_only', 'Action réservée aux administrateurs.'],
  ['catalog_source_required', 'Choisissez le modèle de séance à publier.'],
  ['catalog_source_not_found', 'Modèle source introuvable (il doit vous appartenir).'],
  ['catalog_source_empty', 'Le modèle choisi ne contient aucun exercice.'],
  [
    'catalog_private_exercise',
    'Le modèle contient des exercices personnels : remplacez-les par des exercices du catalogue public.',
  ],
  ['catalog_invalid_slug', 'Slug invalide : minuscules, chiffres et tirets uniquement.'],
  ['catalog_title_required', 'Le titre est obligatoire.'],
  ['catalog_invalid_level', 'Niveau invalide.'],
  ['catalog_invalid_duration', 'La durée doit être comprise entre 1 et 300 minutes.'],
  ['catalog_template_not_found', "Cette entrée n'existe plus dans le catalogue."],
]

export function toAdminCatalogError(error: unknown): Error {
  const message = getGraphqlErrorMessage(error)
  const known = ADMIN_CATALOG_ERRORS.find(([code]) => message.includes(code))
  if (known) {
    return new Error(known[1])
  }

  if (message.toLowerCase().includes('database query error')) {
    return new Error(
      "Enregistrement refusé par le serveur. Vérifiez que le modèle n'utilise que des exercices publics.",
    )
  }

  return new Error(message || "Impossible d'enregistrer le modèle du catalogue.")
}
