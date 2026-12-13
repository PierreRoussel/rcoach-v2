import manifest from '@/content/catalog/generator-templates.manifest.json'

/** Objectifs du générateur (marketing). */
export const WORKOUT_GENERATOR_GOALS = [
  'seche',
  'prise_masse',
  'maintien',
  'remise_forme',
] as const

export type WorkoutGeneratorGoal = (typeof WORKOUT_GENERATOR_GOALS)[number]

/** Zones / focus musculaire. */
export const WORKOUT_GENERATOR_FOCUSES = [
  'full_body',
  'haut',
  'bas',
  'pectoraux',
] as const

export type WorkoutGeneratorFocus = (typeof WORKOUT_GENERATOR_FOCUSES)[number]

export const WORKOUT_GENERATOR_LEVELS = [
  'debutant',
  'intermediaire',
  'avance',
] as const

export type WorkoutGeneratorLevel = (typeof WORKOUT_GENERATOR_LEVELS)[number]

export type GeneratorTemplateRule = {
  catalogSlug: string
  titleFr: string
  summaryMuscles: string
  durationMinutes: number
  goals: WorkoutGeneratorGoal[]
  focus: WorkoutGeneratorFocus[]
  level: WorkoutGeneratorLevel
  weight: number
  sortOrder: number
}

export type WorkoutGeneratorInput = {
  age: number
  heightCm: number
  weightKg: number
  goal: WorkoutGeneratorGoal
  focus: WorkoutGeneratorFocus
  level?: WorkoutGeneratorLevel
}

export type ScoredGeneratorTemplate = {
  template: GeneratorTemplateRule
  score: number
}

export type WorkoutGeneratorMatchResult = {
  primary: GeneratorTemplateRule
  alternates: GeneratorTemplateRule[]
}

const GOAL_SCORE = 40
const FOCUS_SCORE = 35
const LEVEL_EXACT_SCORE = 25
const LEVEL_ADJACENT_SCORE = 8

const LEVEL_ORDER: Record<WorkoutGeneratorLevel, number> = {
  debutant: 0,
  intermediaire: 1,
  avance: 2,
}

function levelDistance(
  a: WorkoutGeneratorLevel,
  b: WorkoutGeneratorLevel,
): number {
  return Math.abs(LEVEL_ORDER[a] - LEVEL_ORDER[b])
}

export function resolveGeneratorLevel(
  input: Pick<WorkoutGeneratorInput, 'age' | 'level'>,
): WorkoutGeneratorLevel {
  if (input.level) {
    return input.level
  }

  if (input.age >= 50) {
    return 'intermediaire'
  }

  return 'debutant'
}

export function normalizeGeneratorInput(
  raw: Partial<WorkoutGeneratorInput>,
): WorkoutGeneratorInput | null {
  const age = Number(raw.age)
  const heightCm = Number(raw.heightCm)
  const weightKg = Number(raw.weightKg)

  if (!Number.isFinite(age) || age < 14 || age > 90) {
    return null
  }
  if (!Number.isFinite(heightCm) || heightCm < 120 || heightCm > 230) {
    return null
  }
  if (!Number.isFinite(weightKg) || weightKg < 35 || weightKg > 250) {
    return null
  }

  const goal = raw.goal
  const focus = raw.focus ?? 'full_body'
  if (!goal || !WORKOUT_GENERATOR_GOALS.includes(goal)) {
    return null
  }
  if (!WORKOUT_GENERATOR_FOCUSES.includes(focus)) {
    return null
  }

  const level =
    raw.level && WORKOUT_GENERATOR_LEVELS.includes(raw.level)
      ? raw.level
      : undefined

  return {
    age,
    heightCm,
    weightKg,
    goal,
    focus,
    level,
  }
}

export function scoreGeneratorTemplate(
  template: GeneratorTemplateRule,
  input: WorkoutGeneratorInput,
): number {
  const level = resolveGeneratorLevel(input)
  let score = 0

  if (template.goals.includes(input.goal)) {
    score += GOAL_SCORE
  }

  if (template.focus.includes(input.focus)) {
    score += FOCUS_SCORE
  }

  const distance = levelDistance(template.level, level)
  if (distance === 0) {
    score += LEVEL_EXACT_SCORE
  } else if (distance === 1) {
    score += LEVEL_ADJACENT_SCORE
  }

  // Priorité catalogue (tie-break léger avant sort_order).
  score += template.weight / 1000

  return score
}

export function compareScoredTemplates(
  a: ScoredGeneratorTemplate,
  b: ScoredGeneratorTemplate,
): number {
  if (b.score !== a.score) {
    return b.score - a.score
  }
  if (a.template.sortOrder !== b.template.sortOrder) {
    return a.template.sortOrder - b.template.sortOrder
  }
  return a.template.catalogSlug.localeCompare(b.template.catalogSlug, 'fr')
}

export function listGeneratorTemplates(): GeneratorTemplateRule[] {
  return manifest.templates as GeneratorTemplateRule[]
}

export function getGeneratorTemplateBySlug(
  slug: string,
): GeneratorTemplateRule | undefined {
  return listGeneratorTemplates().find((entry) => entry.catalogSlug === slug)
}

export function matchWorkoutGeneratorTemplates(
  input: WorkoutGeneratorInput,
  templates: GeneratorTemplateRule[] = listGeneratorTemplates(),
): WorkoutGeneratorMatchResult | null {
  const scored = templates
    .map((template) => ({
      template,
      score: scoreGeneratorTemplate(template, input),
    }))
    .filter(
      (entry) =>
        entry.template.goals.includes(input.goal) ||
        entry.template.focus.includes(input.focus),
    )
    .sort(compareScoredTemplates)

  if (!scored.length) {
    return null
  }

  const primary = scored[0]!.template
  const alternates = scored
    .slice(1, 3)
    .map((entry) => entry.template)
    .filter((template) => template.catalogSlug !== primary.catalogSlug)

  return { primary, alternates }
}

export const WORKOUT_GENERATOR_GOAL_LABELS: Record<WorkoutGeneratorGoal, string> = {
  seche: 'Sèche / perte de gras',
  prise_masse: 'Prise de masse',
  maintien: 'Maintien',
  remise_forme: 'Remise en forme',
}

export const WORKOUT_GENERATOR_FOCUS_LABELS: Record<
  WorkoutGeneratorFocus,
  string
> = {
  full_body: 'Full body',
  haut: 'Haut du corps',
  bas: 'Bas du corps',
  pectoraux: 'Pectoraux',
}

export const WORKOUT_GENERATOR_LEVEL_LABELS: Record<
  WorkoutGeneratorLevel,
  string
> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
}