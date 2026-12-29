import { z } from 'zod'

/**
 * Brouillon de la première configuration (objectif poids et nutrition), partagé par les deux
 * assistants. Gardé dans localStorage : Android peut fermer l'app en arrière-plan, et les
 * informations déjà saisies ne doivent pas être redemandées. Données de santé : clé par
 * compte, purgée à la déconnexion (`USER_SCOPED_LOCAL_STORAGE_PREFIXES`).
 */
export const GOAL_SETUP_DRAFT_PREFIX = 'goal-setup-draft:'
const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60_000

const draftSchema = z.object({
  savedAt: z.number(),
  form: z.object({
    sex: z.enum(['male', 'female']),
    age: z.string(),
    heightCm: z.string(),
    weightKg: z.string(),
    activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active']),
    dailyCalories: z.string(),
    macroDistribution: z.object({ carbs: z.number(), protein: z.number(), fat: z.number() }),
    mealDistribution: z.object({
      breakfast: z.number(),
      lunch: z.number(),
      snack: z.number(),
      dinner: z.number(),
    }),
  }),
  /** Profil pour lequel les calories ont été calculées : inchangé, une saisie manuelle est gardée. */
  caloriesKey: z.string().nullable(),
  targetWeight: z.string(),
  /** Étape de l'assistant d'objectif poids. */
  goalStep: z.number().int().min(0).max(3),
})

export type GoalSetupDraft = z.infer<typeof draftSchema>

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function resolveStorage(storage?: DraftStorage): DraftStorage | null {
  if (storage) return storage
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function readGoalSetupDraft(
  userId: string | null | undefined,
  storage?: DraftStorage,
  now = Date.now(),
): GoalSetupDraft | null {
  if (!userId) return null
  try {
    const raw = resolveStorage(storage)?.getItem(GOAL_SETUP_DRAFT_PREFIX + userId)
    if (!raw) return null
    const draft = draftSchema.safeParse(JSON.parse(raw))
    return draft.success && now - draft.data.savedAt <= DRAFT_MAX_AGE_MS ? draft.data : null
  } catch {
    return null
  }
}

export function writeGoalSetupDraft(
  userId: string | null | undefined,
  draft: Omit<GoalSetupDraft, 'savedAt'>,
  storage?: DraftStorage,
  now = Date.now(),
) {
  if (!userId) return
  try {
    resolveStorage(storage)?.setItem(
      GOAL_SETUP_DRAFT_PREFIX + userId,
      JSON.stringify({ ...draft, savedAt: now } satisfies GoalSetupDraft),
    )
  } catch {
    // Stockage indisponible : la saisie reste en mémoire tant que l'assistant est ouvert.
  }
}

export function clearGoalSetupDraft(userId: string | null | undefined, storage?: DraftStorage) {
  if (!userId) return
  try {
    resolveStorage(storage)?.removeItem(GOAL_SETUP_DRAFT_PREFIX + userId)
  } catch {
    // Stockage indisponible : rien à effacer.
  }
}

/** Nombre saisi au clavier français (« 72,5 ») ou avec un point. NaN si vide ou invalide. */
export function parseMetricInput(value: string): number {
  const text = value.trim().replace(',', '.')
  return text === '' ? Number.NaN : Number(text)
}
