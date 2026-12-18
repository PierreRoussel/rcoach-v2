import { exerciseSlugFr } from '@/lib/seo/exercise-slugs'
import type { Equipment, MuscleGroup } from '@/lib/workout/exercise-meta'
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

const MIN_SENTENCE_WORDS = 3

/**
 * Phrases utiles d'un texte du catalogue, sans les intertitres collés au texte
 * (« Exécution. », « Position de départ : … » → « … ») ni les phrases d'un ou
 * deux mots (« Allongez-vous. »).
 */
export function meaningfulSentences(text: string | null | undefined): string[] {
  const clean = text?.replace(/\s+/g, ' ').trim()
  if (!clean) {
    return []
  }

  return clean
    .split(/(?<=[.!?…])\s+/)
    .map((sentence) => {
      const withoutHeading = sentence.replace(/^(?:[^\s:.!?]+\s){0,2}[^\s:.!?]+\s?:\s*/, '').trim()
      const capitalized = withoutHeading.charAt(0).toUpperCase() + withoutHeading.slice(1)
      return /[.!?…]$/.test(capitalized) ? capitalized : `${capitalized}.`
    })
    .filter(
      (sentence) =>
        !/:\s*\.?$/.test(sentence) &&
        sentence.split(' ').filter((word) => /\p{L}/u.test(word)).length >= MIN_SENTENCE_WORDS,
    )
}

/**
 * Résumé pour la meta description : phrases utiles de la description, du
 * résumé, de la mise en place puis de l'exécution, tant qu'elles tiennent dans
 * `maxLength` (au moins une).
 */
function summaryWithin(sources: Array<string | null | undefined>, maxLength: number): string {
  const picked: string[] = []
  let length = 0
  for (const sentence of sources.flatMap((source) => meaningfulSentences(source))) {
    if (picked.includes(sentence)) {
      continue
    }
    const nextLength = length + (picked.length > 0 ? 1 : 0) + sentence.length
    if (picked.length > 0 && nextLength > maxLength) {
      break
    }
    picked.push(sentence)
    length = nextLength
  }
  return picked.join(' ')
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
  const summary = summaryWithin(
    [descriptionFr, coaching?.summary, coaching?.setup, coaching?.execution],
    MAX_DESCRIPTION_LENGTH - context.length - 3,
  )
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

const NAME_STOP_WORDS = new Set([
  'a', 'au', 'aux', 'avec', 'd', 'de', 'des', 'du', 'en', 'et', 'l', 'la', 'le', 'les', 'sur', 'un', 'une',
])

function nameTokens(item: Pick<PublicExerciseCatalogItem, 'name' | 'nameFr'>): Set<string> {
  return new Set(
    exerciseSlugFr({ name: item.name, name_fr: item.nameFr })
      .split('-')
      .filter((token) => token.length > 1 && !NAME_STOP_WORDS.has(token)),
  )
}

/**
 * Autres fiches du même groupe pour le maillage interne : les variantes (mots
 * du nom en commun : « Rowing barre » → « Rowing haltère ») d'abord, puis le
 * même équipement, puis l'ordre du catalogue ; sans la fiche courante ni ses
 * homonymes.
 */
export function pickRelatedExercises<T extends PublicExerciseCatalogItem>(
  exercise: T,
  group: readonly T[],
  limit = 6,
): T[] {
  const ownBase = exerciseSlugFr({ name: exercise.name, name_fr: exercise.nameFr })
  const ownTokens = nameTokens(exercise)
  const candidates = group.filter((item) => {
    if (item.id === exercise.id || !item.catalogSlug) {
      return false
    }
    const base = exerciseSlugFr({ name: item.name, name_fr: item.nameFr })
    // Les slugs suffixés sont des homonymes : leur canonique est la fiche de base.
    return base !== ownBase && item.catalogSlug === base
  })

  const score = (item: T) => {
    let shared = 0
    for (const token of nameTokens(item)) {
      if (ownTokens.has(token)) shared += 1
    }
    return shared * 2 + (item.equipment === exercise.equipment ? 1 : 0)
  }
  return candidates
    .map((item, index) => ({ item, index, score: score(item) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.item)
}

const GROUP_TARGET: Partial<Record<MuscleGroup, string>> = {
  chest: 'les pectoraux',
  back: 'le dos',
  shoulders: 'les épaules',
  biceps: 'les biceps',
  triceps: 'les triceps',
  legs: 'les jambes',
  glutes: 'les fessiers',
  abs: 'les abdominaux',
}

const EQUIPMENT_PHRASE: Partial<Record<Equipment, string>> = {
  barbell: 'à la barre',
  dumbbell: 'aux haltères',
  cable: 'à la poulie',
  machine: 'sur machine',
  bodyweight: 'au poids du corps',
  kettlebell: 'au kettlebell',
  band: 'avec un élastique',
  ez_bar: 'à la barre EZ',
  smith_machine: 'à la barre guidée',
  trap_bar: 'à la trap bar',
}

/**
 * Phrase de définition en tête de fiche (réponse directe pour les moteurs) :
 * construite avec le seul groupe musculaire et l'équipement du catalogue.
 */
export function exerciseLeadSentence(input: {
  name: string
  muscleGroup: MuscleGroup
  equipment: string | null
}): string {
  const equipment = EQUIPMENT_PHRASE[(input.equipment ?? '').toLowerCase() as Equipment]
  const target = GROUP_TARGET[input.muscleGroup]
  const kind =
    input.muscleGroup === 'cardio'
      ? 'exercice de cardio'
      : input.muscleGroup === 'full_body'
        ? 'exercice de musculation qui sollicite le corps entier'
        : `exercice de musculation pour ${target ?? 'le corps entier'}`
  return `${input.name} : ${kind}${equipment ? `, réalisé ${equipment}` : ''}.`
}

/** Matériel cité dans le HowTo (rien pour le poids du corps ou « autre »). */
export function exerciseHowToTools(equipmentLabel: string | null, equipment: string | null): string[] {
  const key = (equipment ?? '').toLowerCase()
  if (!equipmentLabel || key === 'bodyweight' || key === 'other') {
    return []
  }
  return [equipmentLabel]
}

/**
 * Étapes du HowTo d'une fiche : mise en place et exécution (étapes), repères
 * (conseils). `null` sans étape réelle ou avec moins de deux éléments.
 */
export function exerciseHowToParts(
  coaching: ExerciseCoachingCues | null,
): { steps: Array<{ name: string; text: string }>; tips: string[] } | null {
  if (!coaching) {
    return null
  }

  const steps: Array<{ name: string; text: string }> = []
  if (coaching.setup?.trim()) {
    steps.push({ name: 'Mise en place', text: coaching.setup.trim() })
  }
  if (coaching.execution?.trim()) {
    steps.push({ name: 'Exécution', text: coaching.execution.trim() })
  }
  const tips = (coaching.cues ?? []).map((cue) => cue.trim()).filter(Boolean)

  return steps.length > 0 && steps.length + tips.length >= 2 ? { steps, tips } : null
}

/** Articles du blog proposés sous une fiche (slugs de `src/content/blog`). */
const STRENGTH_READING = [
  'echauffement-musculation-montee-en-charge',
  'surcharge-progressive-musculation',
  'volume-entrainement-musculation',
]
const CONDITIONING_READING = [
  'programme-full-body-3-jours',
  'programme-musculation-debutant',
  'suivre-seances-montre-wear-os',
]

export function exerciseReadingSlugs(muscleGroup: MuscleGroup): string[] {
  return muscleGroup === 'cardio' || muscleGroup === 'full_body'
    ? CONDITIONING_READING
    : STRENGTH_READING
}

/**
 * Titre et description d'une page de groupe musculaire, avec le nombre réel de
 * fiches et les équipements les plus représentés.
 */
export function buildExerciseGroupSeoMeta(input: {
  muscleGroup: MuscleGroup
  label: string
  exercises: ReadonlyArray<Pick<PublicExerciseCatalogItem, 'equipment'>>
  equipmentLabel: (equipment: string) => string | null
}): { title: string; description: string } {
  const count = input.exercises.length
  const target =
    input.muscleGroup === 'cardio'
      ? 'le cardio'
      : (GROUP_TARGET[input.muscleGroup] ?? input.label.toLowerCase())
  const heading =
    input.muscleGroup === 'cardio'
      ? 'Exercices de cardio'
      : input.muscleGroup === 'full_body'
        ? 'Exercices corps entier'
        : `Exercices pour ${target}`
  const fiches = `${count} fiche${count > 1 ? 's' : ''}`
  const title = [`${heading} : ${fiches} expliquées`, `${heading} : ${fiches}`, heading].find(
    (candidate) => candidate.length <= MAX_TITLE_LENGTH,
  ) ?? heading

  const byEquipment = new Map<string, number>()
  for (const exercise of input.exercises) {
    const key = exercise.equipment.toLowerCase()
    if (key === 'other') continue
    byEquipment.set(key, (byEquipment.get(key) ?? 0) + 1)
  }
  const equipments = [...byEquipment.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([key]) => input.equipmentLabel(key)?.toLowerCase())
    .filter(Boolean)

  const subject = input.muscleGroup === 'full_body' ? 'pour tout le corps' : `pour ${target}`
  const description =
    count === 0
      ? `Exercices de musculation ${subject} : fiches RCoach en français (catalogue public).`
      : `${count} exercice${count > 1 ? 's' : ''} ${subject}${
          equipments.length > 0 ? ` (${equipments.join(', ')}…)` : ''
        } : une fiche par mouvement avec consignes d’exécution, gratuite et en français.`

  return { title, description: truncateAtWord(description, MAX_DESCRIPTION_LENGTH) }
}
