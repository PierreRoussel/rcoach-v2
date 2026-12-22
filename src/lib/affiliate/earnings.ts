import { PREMIUM_PLAN } from '@/lib/subscription/plans'
import { COACH_PLANS } from '@/content/marketing/coach-landing'

/**
 * Simulateur de gains du programme de parrainage / affiliation.
 * Règles : spéc « Affiliation et parrainage RCoach » (v1). Tout est estimatif :
 * le programme n'est pas encore actif.
 */
export const AFFILIATE_RULES = {
  /** Commission du coach sur l'abonnement Premium de ses clients, pendant 12 mois. */
  coachCommissionRate: 0.3,
  commissionMonths: 12,
  /** Part du prix payé qui sert de base : hors TVA (20 %) et frais store/paiement (15 %). */
  netShareOfPrice: (1 / 1.2) * 0.85,
  athleteFreeMonthsCap: 12,
  coachFreeMonthsCap: 6,
} as const

const premiumMonthlyCents = PREMIUM_PLAN.monthlyPriceCents
const premiumAnnualCents = PREMIUM_PLAN.annualPriceCents
const coachProMonthlyCents = COACH_PLANS.find((p) => p.id === 'pro')?.monthlyPriceCents ?? 2900

export type CoachSimulationInput = {
  /** Clients actifs suivis par le coach. */
  clients: number
  /** Part des clients qui passent Premium (0 à 1). */
  premiumShare: number
  /** Part de ces clients en abonnement annuel (0 à 1). */
  annualShare: number
  /** Coachs parrainés qui prennent Pro dans l'année. */
  coachReferrals: number
}

export type CoachSimulationResult = {
  premiumClients: number
  monthlyCommissionCents: number
  yearlyCommissionCents: number
  /** Part de l'abonnement Coach Pro couverte par la commission (0 à n). */
  proCoverage: number
  freeProMonths: number
  freeProValueCents: number
  totalYearlyValueCents: number
}

function premiumAverageMonthlyCents(annualShare: number) {
  const share = clamp01(annualShare)
  return (1 - share) * premiumMonthlyCents + share * (premiumAnnualCents / 12)
}

export function simulateCoachEarnings(input: CoachSimulationInput): CoachSimulationResult {
  const clients = Math.max(0, Math.floor(input.clients))
  const premiumClients = Math.round(clients * clamp01(input.premiumShare))
  const perClient =
    premiumAverageMonthlyCents(input.annualShare) *
    AFFILIATE_RULES.netShareOfPrice *
    AFFILIATE_RULES.coachCommissionRate
  const monthlyCommissionCents = Math.round(premiumClients * perClient)
  const yearlyCommissionCents = monthlyCommissionCents * AFFILIATE_RULES.commissionMonths
  const freeProMonths = Math.min(
    Math.max(0, Math.floor(input.coachReferrals)),
    AFFILIATE_RULES.coachFreeMonthsCap,
  )
  const freeProValueCents = freeProMonths * coachProMonthlyCents
  return {
    premiumClients,
    monthlyCommissionCents,
    yearlyCommissionCents,
    proCoverage: monthlyCommissionCents / coachProMonthlyCents,
    freeProMonths,
    freeProValueCents,
    totalYearlyValueCents: yearlyCommissionCents + freeProValueCents,
  }
}

export type AthleteSimulationInput = {
  /** Amis parrainés qui s'abonnent à Premium dans l'année. */
  friendsSubscribed: number
}

export type AthleteSimulationResult = {
  freeMonths: number
  freeValueCents: number
  /** Mois offerts au-delà du plafond annuel, non comptés. */
  overCap: number
  friendsValueCents: number
}

export function simulateAthleteEarnings(input: AthleteSimulationInput): AthleteSimulationResult {
  const friends = Math.max(0, Math.floor(input.friendsSubscribed))
  const freeMonths = Math.min(friends, AFFILIATE_RULES.athleteFreeMonthsCap)
  return {
    freeMonths,
    freeValueCents: freeMonths * premiumMonthlyCents,
    overCap: friends - freeMonths,
    friendsValueCents: friends * premiumMonthlyCents,
  }
}

export function formatEuros(cents: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100)
}

function clamp01(n: number) {
  return Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0))
}
