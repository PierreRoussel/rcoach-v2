import {
  PREMIUM_ANNUAL_PRICE_CENTS,
  PREMIUM_MONTHLY_PRICE_CENTS,
} from '@/lib/admin/subscription-mrr-cents'
import { FREE_LIFETIME_MEAL_PHOTOS, PREMIUM_MONTHLY_MEAL_PHOTOS } from '@/lib/nutrition/ai-entry/contract'
import type { PremiumFeature } from '@/lib/subscription/entitlements'

export type BillingPeriod = 'monthly' | 'annual'

export type PlanTier = 'free' | 'premium'

export type PlanDefinition = {
  id: PlanTier
  name: string
  description: string
  monthlyPriceCents: number
  annualPriceCents: number
  /**
   * Durée de l'essai gratuit, appliquée côté serveur par `start_my_premium_trial`
   * (`interval '7 days'`, test `plans.test.ts`). Seule durée d'essai affichée.
   */
  trialDays: number
  features: string[]
  entitlements: PremiumFeature[]
}

export const PREMIUM_PLAN: PlanDefinition = {
  id: 'premium',
  name: 'Premium',
  description: 'Progressez plus vite avec un accompagnement complet.',
  /** Mirror admin KPI SQL + Stripe/Play — see `subscription-mrr-cents.ts`. */
  monthlyPriceCents: PREMIUM_MONTHLY_PRICE_CENTS,
  annualPriceCents: PREMIUM_ANNUAL_PRICE_CENTS,
  trialDays: 7,
  features: [
    'Ajustement illimité des charges',
    'Statistiques avancées',
    'Historique illimité',
    'Programmes personnalisés illimités',
    'Modèles de séance illimités',
    'Projection de fin d’objectif',
    'Coach dynamique anti-stagnation',
    'Conseils nutrition personnalisés',
    `Calories par photo : ${PREMIUM_MONTHLY_MEAL_PHOTOS} repas par mois`,
    'Couleurs d’accent Premium et badge sur votre avatar',
  ],
  entitlements: [
    'overload_suggestions',
    'advanced_stats',
    'unlimited_history',
    'unlimited_planning',
    'unlimited_templates',
    'goal_projection',
    'ai_advice',
    'premium_themes',
    'pro_badge',
  ],
}

export const FREE_PLAN: PlanDefinition = {
  id: 'free',
  name: 'Gratuit',
  description: 'L’essentiel pour suivre vos séances et votre nutrition.',
  monthlyPriceCents: 0,
  annualPriceCents: 0,
  trialDays: 0,
  features: [
    'Suivi des séances',
    'Journal nutrition (sans coaching)',
    '1 conseil de charge par jour',
    'Historique sur 4 semaines',
    '1 programme actif',
    '6 modèles de séance',
    'Progression sans date prévisionnelle',
  ],
  entitlements: [],
}

export const COMPARE_FEATURES = [
  { id: 'overload', label: 'Ajustement des charges', free: '1/jour', premium: 'Illimité' },
  { id: 'stats', label: 'Statistiques avancées', free: false, premium: true },
  { id: 'history', label: 'Historique des séances', free: '4 semaines', premium: 'Illimité' },
  { id: 'planning', label: 'Programmes actifs', free: '1', premium: 'Illimité' },
  { id: 'templates', label: 'Modèles de séance', free: '6', premium: 'Illimité' },
  { id: 'goal_projection', label: 'Projection objectif poids', free: false, premium: true },
  {
    id: 'goal_coaching',
    label: 'Coach dynamique anti-stagnation',
    free: false,
    premium: true,
  },
  { id: 'nutrition_advice', label: 'Conseils nutrition', free: false, premium: 'Illimité' },
  {
    id: 'meal_photo',
    label: 'Calories par photo',
    free: `${FREE_LIFETIME_MEAL_PHOTOS} offertes`,
    premium: `${PREMIUM_MONTHLY_MEAL_PHOTOS} par mois`,
  },
  { id: 'themes', label: 'Couleurs d’accent Premium', free: false, premium: true },
  { id: 'badge', label: 'Badge Pro sur l’avatar', free: false, premium: true },
] as const

export function formatPriceEuros(cents: number): string {
  if (cents === 0) {
    return '0 €'
  }

  const euros = cents / 100
  return euros % 1 === 0 ? `${euros} €` : `${euros.toFixed(2).replace('.', ',')} €`
}

export function annualSavingsPercent(plan: PlanDefinition): number {
  if (plan.monthlyPriceCents === 0) {
    return 0
  }

  const monthlyTotal = plan.monthlyPriceCents * 12
  const savings = monthlyTotal - plan.annualPriceCents
  return Math.round((savings / monthlyTotal) * 100)
}

export function monthlyEquivalentFromAnnual(plan: PlanDefinition): string {
  const monthlyCents = Math.round(plan.annualPriceCents / 12)
  return formatPriceEuros(monthlyCents)
}

/** Formulation unique de l'essai sur le site : « Essai gratuit de 7 jours ». */
export function trialLabel(plan: PlanDefinition = PREMIUM_PLAN): string {
  return `Essai gratuit de ${plan.trialDays} jours`
}

export type PeriodPrice = {
  /** Prix affiché en gros, ramené au mois. */
  price: string
  unit: '/ mois'
  /** Ligne sous le prix : montant réellement facturé. */
  billing: string
  /** Économie de l'annuel par rapport à 12 mensualités (0 en mensuel). */
  savingsPercent: number
}

/** Prix d'une offre pour la période choisie (bascule Mensuel / Annuel des tarifs). */
export function priceForPeriod(plan: PlanDefinition, period: BillingPeriod): PeriodPrice {
  if (period === 'monthly') {
    return {
      price: formatPriceEuros(plan.monthlyPriceCents),
      unit: '/ mois',
      billing: 'Facturé chaque mois, sans engagement',
      savingsPercent: 0,
    }
  }

  return {
    price: monthlyEquivalentFromAnnual(plan),
    unit: '/ mois',
    billing: `Facturé ${formatPriceEuros(plan.annualPriceCents)} par an au lieu de ${formatPriceEuros(plan.monthlyPriceCents * 12)}`,
    savingsPercent: annualSavingsPercent(plan),
  }
}
