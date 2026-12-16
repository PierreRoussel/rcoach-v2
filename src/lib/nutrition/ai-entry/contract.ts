/**
 * Contrat de la saisie de repas assistée par IA (texte libre → aliments).
 * Partagé avec la fonction Nhost `analyze-meal-text` : ce fichier ne doit
 * importer que `zod`.
 */
import { z } from 'zod'

export const AI_MEAL_TEXT_FEATURE = 'meal_text'
export const AI_MEAL_TEXT_DAILY_QUOTA = 3
export const AI_MEAL_TEXT_MAX_LENGTH = 1000
export const AI_MEAL_TEXT_MAX_ITEMS = 20
export const AI_MEAL_TIME_ZONE = 'Europe/Paris'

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
