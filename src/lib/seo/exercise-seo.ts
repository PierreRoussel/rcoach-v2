import { exerciseSlugFr } from '@/lib/seo/exercise-slugs'
import type { PublicExerciseCatalogItem } from '@/lib/seo/public-exercise-catalog'
import {
  hasCoachingContent,
  type ExerciseCoachingCues,
} from '@/lib/workout/exercise-coaching'

/** Titre affiché ≤ 60 caractères une fois suffixé par « — RCoach » (PageMeta). */
const MAX_TITLE_LENGTH = 51
const MIN_DESCRIPTION_LENGTH = 70
const MAX_DESCRIPTION_LENGTH = 160

/**
 * Slug canonique d'une fiche : un homonyme du catalogue reçoit un slug suffixé
 * (`pont-fessier-555e775e`) ; sa page désigne la fiche de base (`pont-fessier`)
 * comme canonique, pour ne pas indexer deux pages au même titre.
 */
export function exerciseCanonicalSlug(
  item: Pick<PublicExerciseCatalogItem, 'name' | 'nameFr' | 'catalogSlug'>,
  requestedSlug: string,
): string {
  const base = exerciseSlugFr({ name: item.name, name_fr: item.nameFr })
  const current = item.catalogSlug ?? requestedSlug
  return current.length === base.length + 9 && /^-[0-9a-f]{8}$/.test(current.slice(base.length)) &&
    current.startsWith(base)
    ? base
    : current
}

function truncateAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) {
    return clean
  }

  const cut = clean.slice(0, max - 1)
  const lastSpace = cut.lastIndexOf(' ')
  const head = lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut
  return `${head.replace(/[\s,;:.–—-]+$/, '')}…`
}

function firstSentence(text: string | undefined): string | null {
  const clean = text?.replace(/\s+/g, ' ').trim()
  if (!clean) {
    return null
  }

  const match = /^(.+?[.!?])(\s|$)/.exec(clean)
  return match?.[1] ?? clean
}

export type ExerciseSeoMeta = {
  title: string
  description: string
  /** `false` : fiche sans description ni conseils (contenu mince) → noindex. */
  indexable: boolean
}

/**
 * Titre et description d'une fiche, construits uniquement avec les données du
 * catalogue (aucun texte inventé) : le titre annonce ce que la page contient
 * vraiment (exécution, erreurs), la description reprend la description ou le
 * résumé des conseils.
 */
export function buildExerciseSeoMeta(input: {
  name: string
  groupLabel: string
  equipmentLabel: string | null
  descriptionFr: string | null
  coaching: ExerciseCoachingCues | null
}): ExerciseSeoMeta {
  const { name, coaching } = input
  const group = input.groupLabel.toLowerCase()
  const hasExecution = Boolean(coaching?.setup?.trim() || coaching?.execution?.trim())
  const hasMistakes = Boolean(coaching?.mistakes?.length)

  const titleCandidates = [
    hasExecution && hasMistakes ? `${name} : exécution et erreurs à éviter` : null,
    hasExecution ? `${name} : bien l’exécuter` : null,
    `${name} (${group})`,
  ].filter((candidate): candidate is string => Boolean(candidate))
  const title =
    titleCandidates.find((candidate) => candidate.length <= MAX_TITLE_LENGTH) ??
    truncateAtWord(name, MAX_TITLE_LENGTH)

  const descriptionFr = input.descriptionFr?.trim() ?? ''
  const context = input.equipmentLabel
    ? `${name} (${group}, ${input.equipmentLabel.toLowerCase()})`
    : `${name} (${group})`
  const summary = descriptionFr || firstSentence(coaching?.summary) || firstSentence(coaching?.execution)
  const details = [
    hasExecution ? 'mise en place et exécution' : null,
    coaching?.cues?.length ? 'repères' : null,
    hasMistakes ? 'erreurs fréquentes' : null,
  ].filter(Boolean)

  let description: string
  if (descriptionFr.length >= MIN_DESCRIPTION_LENGTH) {
    description = descriptionFr
  } else if (summary) {
    description = `${context} : ${summary}`
  } else if (details.length > 0) {
    description = `${context} : ${details.join(', ')} expliqués pas à pas.`
  } else {
    description = `Fiche exercice ${context} dans le catalogue RCoach.`
  }

  return {
    title,
    description: truncateAtWord(description, MAX_DESCRIPTION_LENGTH),
    indexable: hasCoachingContent(coaching, input.descriptionFr),
  }
}

/**
 * Autres fiches du même groupe pour le maillage interne : même équipement
 * d'abord, puis l'ordre du catalogue ; sans la fiche courante ni ses homonymes.
 */
export function pickRelatedExercises<T extends PublicExerciseCatalogItem>(
  exercise: T,
  group: readonly T[],
  limit = 4,
): T[] {
  const ownBase = exerciseSlugFr({ name: exercise.name, name_fr: exercise.nameFr })
  const candidates = group.filter((item) => {
    if (item.id === exercise.id || !item.catalogSlug) {
      return false
    }
    const base = exerciseSlugFr({ name: item.name, name_fr: item.nameFr })
    // Les slugs suffixés sont des homonymes : leur canonique est la fiche de base.
    return base !== ownBase && item.catalogSlug === base
  })

  const sameEquipment = candidates.filter((item) => item.equipment === exercise.equipment)
  const others = candidates.filter((item) => item.equipment !== exercise.equipment)
  return [...sameEquipment, ...others].slice(0, limit)
}
