/**
 * Contrat de la saisie de repas assistée par IA (texte libre ou photo → aliments).
 * Partagé avec les fonctions Nhost `analyze-meal-text` et `analyze-meal-photo` :
 * ce fichier ne doit importer que `zod`.
 */
import { z } from 'zod'

export const AI_MEAL_TEXT_FEATURE = 'meal_text'
export const AI_MEAL_TEXT_DAILY_QUOTA = 3
export const AI_MEAL_TEXT_MAX_LENGTH = 1000
export const AI_MEAL_TEXT_MAX_ITEMS = 20
export const AI_MEAL_TIME_ZONE = 'Europe/Paris'

export const AI_MEAL_PHOTO_FEATURE = 'meal_photo'
/** Quotas photo : modifier ici pour ajuster (serveur, messages et offre suivent). */
export const FREE_LIFETIME_MEAL_PHOTOS = 3
export const PREMIUM_MONTHLY_MEAL_PHOTOS = 60
/** Essais par mois UTC, échecs et photos sans aliment compris (gratuits mais facturés à RCoach). */
export const FREE_MONTHLY_PHOTO_ATTEMPTS = 10
export const PREMIUM_MONTHLY_PHOTO_ATTEMPTS = 120
export const AI_MEAL_PHOTO_NOTE_MAX_LENGTH = 300
/** Grand côté de la photo envoyée (px) : coût en tokens proportionnel à la surface. */
export const AI_MEAL_PHOTO_MAX_SIDE = 1024
export const AI_MEAL_PHOTO_MAX_BASE64_LENGTH = 1.5 * 1024 * 1024

export const AI_MEAL_GRAMS_SOURCES = ['explicit', 'count', 'visual', 'portion'] as const
export type AiMealGramsSource = (typeof AI_MEAL_GRAMS_SOURCES)[number]
export const AI_MEAL_PORTIONS = ['petite', 'normale', 'grande'] as const

export const AI_MEAL_UNITS = [
  'g',
  'ml',
  'cuillere_soupe',
  'cuillere_cafe',
  'tranche',
  'bol',
  'pot',
  'unite',
  'portion',
] as const
export type AiMealUnit = (typeof AI_MEAL_UNITS)[number]

export const aiMealItemSchema = z.object({
  label: z.string().trim().min(1).max(120),
  quantity: z.number().positive().max(10000),
  unit: z.enum(AI_MEAL_UNITS),
  gramsEstimate: z.number().positive().max(5000),
  searchQuery: z.string().trim().min(1).max(80),
  confidence: z.number().min(0).max(1),
  /** Repli « Saisie rapide » uniquement : jamais utilisé pour un aliment du catalogue. */
  estimatedKcal: z.number().min(0).max(10000).nullable().default(null),
  // Champs ajoutés avec l'analyse photo. Optionnels et tolérants : une valeur absente
  // (ancienne fonction) ou inattendue ne doit jamais faire échouer toute l'analyse.
  /** Clé de `food-reference.ts` ; null si aucun aliment du référentiel ne correspond. */
  foodKey: z.string().max(60).nullable().optional().catch(null),
  /** Marque citée par l'utilisateur ou lisible sur l'emballage. */
  brand: z.string().trim().max(60).nullable().optional().catch(null),
  gramsSource: z.enum(AI_MEAL_GRAMS_SOURCES).optional().catch(undefined),
  portion: z.enum(AI_MEAL_PORTIONS).nullable().optional().catch(null),
  /** Seulement sans `foodKey` : permet de recalculer la saisie rapide selon les grammes. */
  kcal100Estimate: z.number().min(0).max(900).nullable().optional().catch(null),
})
export type AiMealItem = z.infer<typeof aiMealItemSchema>

export const aiMealAnalysisSchema = z.object({
  items: z.array(aiMealItemSchema).max(AI_MEAL_TEXT_MAX_ITEMS),
})
export type AiMealAnalysis = z.infer<typeof aiMealAnalysisSchema>

/** Réponse de la fonction : analyse + analyses restantes aujourd'hui. */
export const aiMealAnalysisResponseSchema = aiMealAnalysisSchema.extend({
  remaining: z.number().int().min(0),
})
export type AiMealAnalysisResponse = z.infer<typeof aiMealAnalysisResponseSchema>

export const mealPhotoQuotaSchema = z.object({
  isPremium: z.boolean(),
  period: z.enum(['lifetime', 'month']),
  limit: z.number().int().min(0),
  used: z.number().int().min(0),
  remaining: z.number().int().min(0),
  /** Prochaine remise à zéro (null = jamais, compte gratuit). */
  resetsAt: z.string().nullable(),
})
export type MealPhotoQuota = z.infer<typeof mealPhotoQuotaSchema>

export const mealPhotoResponseSchema = aiMealAnalysisSchema.extend({ quota: mealPhotoQuotaSchema })
export type MealPhotoResponse = z.infer<typeof mealPhotoResponseSchema>

/** Codes d'erreur de `analyze-meal-photo`, traduits en messages côté client. */
export const MEAL_PHOTO_ERROR_CODES = [
  'invalid',
  'photo_quota',
  'rate_limited',
  'photo_attempts',
  'photo_budget',
  'photo_disabled',
  'unavailable',
] as const
export type MealPhotoErrorCode = (typeof MEAL_PHOTO_ERROR_CODES)[number]

function timeZoneOffsetMs(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at)
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  const asUtc = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    value('hour'),
    value('minute'),
    value('second'),
  )
  return asUtc - Math.floor(at.getTime() / 1000) * 1000
}

/** Minuit du jour courant à Paris, en ISO UTC (borne du quota quotidien). */
export function startOfParisDay(now = new Date()) {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', {
    timeZone: AI_MEAL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .split('-')
    .map(Number)
  const utcMidnight = new Date(Date.UTC(year!, month! - 1, day!))
  // Le changement d'heure se fait à 01:00 UTC : l'offset à minuit UTC vaut celui de minuit Paris.
  return new Date(utcMidnight.getTime() - timeZoneOffsetMs(utcMidnight, AI_MEAL_TIME_ZONE)).toISOString()
}

export function remainingAiMealAnalyses(usedToday: number) {
  return Math.max(0, AI_MEAL_TEXT_DAILY_QUOTA - usedToday)
}
