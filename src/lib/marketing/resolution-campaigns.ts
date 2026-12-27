import type { AccentId } from '@/design-system/accents'
import { getCatalogFeature } from '@/content/marketing/features-catalog'
import {
  simulateComeback,
  simulateStrength,
  simulateWeightLoss,
  type ComebackFocus,
  type ComebackInactivity,
  type ResolutionSimulation,
  type StrengthExperience,
  type WeightLossPace,
} from '@/lib/marketing/resolution-simulator'
import { STRENGTH_LIFT_LABELS } from '@/lib/strength/strength-level'
import type { StrengthLift } from '@/lib/strength/strength-reference'

/**
 * Campagnes « bonnes résolutions » : une landing simulateur par objectif, liée depuis un
 * short / réel. Chaque campagne décrit ses questions (3 à 5, une par écran), sa simulation
 * et ce que l'app apporte pour tenir l'objectif.
 */

export type ResolutionAnswers = Record<string, string | number>

export type FunnelChoiceStep = {
  kind: 'choice'
  key: string
  title: string
  hint?: string
  options: { value: string; label: string; hint?: string }[]
}

export type FunnelNumberStep = {
  kind: 'number'
  key: string
  title: string
  hint?: string
  unit: string
  min: number
  max: number
  step: number
  defaultValue: number
  /** Valeurs proposées en un tap (chips). */
  quick?: number[]
  /** Préfixe affiché devant la valeur (ex. « − », « + »). */
  prefix?: string
}

export type FunnelStep = FunnelChoiceStep | FunnelNumberStep

export type CampaignFeatureIcon =
  | 'journal' | 'barcode' | 'sparkles' | 'target' | 'radar' | 'calendar'
  | 'timer' | 'trophy' | 'trending' | 'library' | 'chart' | 'flame' | 'medal' | 'friends'

/** Argument « fonction phare » ; le palier gratuit / Premium vient du catalogue marketing. */
export type CampaignFeature = {
  /** Entrée de `MARKETING_FEATURES_CATALOG` (source du palier) ; absente = gratuite. */
  catalogId?: string
  icon: CampaignFeatureIcon
  title: string
  text: string
}

export const RESOLUTION_CAMPAIGN_SLUGS = ['perte-de-poids', 'force', 'reprise'] as const
export type ResolutionCampaignSlug = (typeof RESOLUTION_CAMPAIGN_SLUGS)[number]

export type ResolutionCampaign = {
  slug: ResolutionCampaignSlug
  path: `/objectif/${ResolutionCampaignSlug}`
  /** Accent de l'app imposé sur la landing, repris par le réel de la campagne. */
  accent: AccentId
  eyebrow: string
  /** Question d'accroche, reprise du short / réel. */
  title: string
  subtitle: string
  startLabel: string
  metaTitle: string
  metaDescription: string
  steps: FunnelStep[]
  /** Paramètres d'URL reconnus (ex. `?kg=5`) → réponses préremplies. */
  searchKeys: Record<string, string>
  /** Phrase au-dessus de la date (ex. « −5 kg possible dès le »). */
  resultLead: (answers: ResolutionAnswers) => string
  simulate: (answers: ResolutionAnswers, startDate: Date) => ResolutionSimulation | null
  /** Fonctions phares mises en avant sous le résultat (gratuites d'abord). */
  features: CampaignFeature[]
  /** Écran « calcul en cours » : lignes cochées une à une. */
  calculating: string[]
}

function num(answers: ResolutionAnswers, key: string) {
  return Number(answers[key])
}

function str<T extends string>(answers: ResolutionAnswers, key: string) {
  return String(answers[key]) as T
}

const WEIGHT_LOSS: ResolutionCampaign = {
  slug: 'perte-de-poids',
  accent: 'aqua',
  path: '/objectif/perte-de-poids',
  eyebrow: 'Objectif 2027',
  title: 'En combien de temps tu peux perdre tes kilos ?',
  subtitle: '3 questions, 20 secondes. On calcule ta date d’arrivée, sans régime extrême.',
  startLabel: 'Calculer ma date',
  metaTitle: 'Simulateur perte de poids : en combien de temps ?',
  metaDescription:
    'Combien de temps pour perdre 5, 10 ou 15 kg ? Simulez votre date d’arrivée à un rythme sain, puis suivez votre objectif gratuitement avec RCoach.',
  steps: [
    {
      kind: 'number',
      key: 'lossKg',
      title: 'Combien de kilos veux-tu perdre ?',
      unit: 'kg',
      prefix: '−',
      min: 1,
      max: 40,
      step: 1,
      defaultValue: 5,
      quick: [3, 5, 10, 15],
    },
    {
      kind: 'number',
      key: 'currentKg',
      title: 'Tu pèses combien aujourd’hui ?',
      hint: 'Le rythme sain se calcule en % de ton poids.',
      unit: 'kg',
      min: 40,
      max: 200,
      step: 0.5,
      defaultValue: 80,
    },
    {
      kind: 'choice',
      key: 'pace',
      title: 'Quel rythme te va ?',
      options: [
        { value: 'doux', label: 'Doux', hint: 'Je change peu mes habitudes' },
        { value: 'equilibre', label: 'Équilibré', hint: 'Le meilleur compromis' },
        { value: 'rapide', label: 'Motivé', hint: 'Je veux des résultats vite' },
      ],
    },
  ],
  searchKeys: { kg: 'lossKg', poids: 'currentKg' },
  resultLead: (a) => `−${num(a, 'lossKg')} kg possible dès le`,
  simulate: (a, start) =>
    simulateWeightLoss(
      { lossKg: num(a, 'lossKg'), currentKg: num(a, 'currentKg'), pace: str<WeightLossPace>(a, 'pace') },
      start,
    ),
  features: [
    { catalogId: 'nutrition-journal', icon: 'journal', title: 'Saisie des aliments 100 % gratuite', text: 'Journal illimité, sans pub, sans abonnement obligatoire.' },
    { catalogId: 'barcode-scan', icon: 'barcode', title: 'Scan des codes-barres', text: 'Le produit et ses macros en une seconde.' },
    { icon: 'sparkles', title: 'Ton repas en une phrase', text: 'Tu décris, l’IA retrouve aliments et quantités (3 fois par jour).' },
    { catalogId: 'goals-basic', icon: 'target', title: 'Objectif de poids et courbe', text: 'Chaque pesée te rapproche de ta date, chaque palier est fêté.' },
    { catalogId: 'goal-coaching', icon: 'radar', title: 'Coach anti-stagnation', text: 'Ton poids stagne ? Il le repère et te dit quoi ajuster.' },
    { catalogId: 'goal-projection', icon: 'calendar', title: 'Ta date recalculée', text: 'La projection suit tes vraies pesées, semaine après semaine.' },
  ],
  calculating: ['Rythme sain pour ton poids', 'Déficit calorique quotidien', 'Ta date d’arrivée'],
}

const STRENGTH: ResolutionCampaign = {
  slug: 'force',
  accent: 'lime',
  path: '/objectif/force',
  eyebrow: 'Objectif 2027',
  title: '+10 kg au développé couché : en combien de temps ?',
  subtitle: '5 questions rapides. On simule ta progression semaine après semaine.',
  startLabel: 'Simuler ma progression',
  metaTitle: 'Simulateur de force : +10 kg au développé couché, en combien de temps ?',
  metaDescription:
    'Développé couché, squat, soulevé de terre : simulez en combien de semaines vous ajoutez 5, 10 ou 20 kg, puis suivez la progression gratuitement avec RCoach.',
  steps: [
    {
      kind: 'choice',
      key: 'lift',
      title: 'Sur quel mouvement ?',
      options: (['bench', 'squat', 'deadlift'] as const).map((value) => ({
        value,
        label: STRENGTH_LIFT_LABELS[value],
      })),
    },
    {
      kind: 'number',
      key: 'currentKg',
      title: 'Ta charge max aujourd’hui ?',
      hint: 'Sur 1 répétition. Une estimation suffit.',
      unit: 'kg',
      min: 10,
      max: 300,
      step: 2.5,
      defaultValue: 60,
    },
    {
      kind: 'number',
      key: 'gainKg',
      title: 'Combien de kilos tu veux ajouter ?',
      unit: 'kg',
      prefix: '+',
      min: 1,
      max: 60,
      step: 1,
      defaultValue: 10,
      quick: [5, 10, 20, 30],
    },
    {
      kind: 'choice',
      key: 'experience',
      title: 'Tu t’entraînes depuis…',
      options: [
        { value: 'debutant', label: 'Moins de 6 mois', hint: 'Les gains arrivent vite' },
        { value: 'intermediaire', label: '6 mois à 2 ans' },
        { value: 'confirme', label: 'Plus de 2 ans' },
      ],
    },
    {
      kind: 'choice',
      key: 'sessions',
      title: 'Combien de séances par semaine ?',
      options: [
        { value: '1', label: '1 séance' },
        { value: '2', label: '2 séances' },
        { value: '3', label: '3 séances', hint: 'Le bon dosage' },
        { value: '4', label: '4 séances ou plus' },
      ],
    },
  ],
  searchKeys: { kg: 'gainKg', mouvement: 'lift', max: 'currentKg' },
  resultLead: (a) =>
    `+${num(a, 'gainKg')} kg au ${STRENGTH_LIFT_LABELS[str<StrengthLift>(a, 'lift')]?.toLowerCase() ?? 'mouvement'} dès le`,
  simulate: (a, start) =>
    simulateStrength(
      {
        lift: str<StrengthLift>(a, 'lift'),
        currentKg: num(a, 'currentKg'),
        gainKg: num(a, 'gainKg'),
        experience: str<StrengthExperience>(a, 'experience'),
        sessionsPerWeek: num(a, 'sessions'),
      },
      start,
    ),
  features: [
    { catalogId: 'active-workout', icon: 'timer', title: 'Séance guidée série par série', text: 'Minuteur de repos et calculateur de disques intégrés.' },
    { catalogId: 'pr-records', icon: 'trophy', title: 'Records repérés tout seuls', text: 'Chaque nouveau record est détecté et fêté.' },
    { catalogId: 'overload-limited', icon: 'trending', title: 'Conseil de charge offert', text: 'Quoi soulever à la prochaine séance, une fois par jour.' },
    { catalogId: 'templates-limited', icon: 'library', title: 'Modèles de séance prêts', text: 'Lance une séance structurée en un tap.' },
    { catalogId: 'overload-unlimited', icon: 'trending', title: 'Ajustement des charges illimité', text: 'Une charge conseillée pour chaque exercice, à chaque séance.' },
    { catalogId: 'advanced-stats', icon: 'chart', title: 'Statistiques avancées', text: 'Volume, intensité et progression muscle par muscle.' },
  ],
  calculating: ['Ton niveau sur ce mouvement', 'Progression semaine par semaine', 'Ta date de record'],
}

const COMEBACK: ResolutionCampaign = {
  slug: 'reprise',
  accent: 'lilac',
  path: '/objectif/reprise',
  eyebrow: 'Objectif 2027',
  title: 'Te remettre au sport : quand verras-tu la différence ?',
  subtitle: '4 questions. On te montre chaque étape jusqu’à la forme retrouvée.',
  startLabel: 'Voir mon plan',
  metaTitle: 'Reprendre le sport : quand verrez-vous la différence ?',
  metaDescription:
    'Reprise après une longue pause : simulez quand vous retrouvez la forme selon votre rythme, puis lancez vos séances gratuitement avec RCoach.',
  steps: [
    {
      kind: 'choice',
      key: 'inactivity',
      title: 'Ta dernière vraie séance de sport ?',
      options: [
        { value: 'moins_6_mois', label: 'Il y a moins de 6 mois' },
        { value: '6_24_mois', label: 'Entre 6 mois et 2 ans' },
        { value: 'plus_2_ans', label: 'Il y a plus de 2 ans' },
        { value: 'jamais', label: 'Je n’en ai jamais vraiment fait' },
      ],
    },
    {
      kind: 'choice',
      key: 'focus',
      title: 'Ce que tu veux ressentir ?',
      options: [
        { value: 'forme', label: 'Être en forme', hint: 'Énergie, souffle, sommeil' },
        { value: 'tonifier', label: 'Me tonifier', hint: 'Un corps plus ferme' },
        { value: 'muscle', label: 'Prendre du muscle', hint: 'Des résultats visibles' },
      ],
    },
    {
      kind: 'choice',
      key: 'sessions',
      title: 'Combien de séances par semaine ?',
      hint: 'Sois réaliste : la régularité bat l’intensité.',
      options: [
        { value: '2', label: '2 séances' },
        { value: '3', label: '3 séances', hint: 'Le plus courant' },
        { value: '4', label: '4 séances' },
        { value: '5', label: '5 séances' },
      ],
    },
    {
      kind: 'choice',
      key: 'minutes',
      title: 'Combien de temps par séance ?',
      options: [
        { value: '20', label: '20 minutes' },
        { value: '30', label: '30 minutes' },
        { value: '45', label: '45 minutes' },
        { value: '60', label: '1 heure' },
      ],
    },
  ],
  searchKeys: {},
  resultLead: (a) =>
    ({
      forme: 'Tu retrouves la forme dès le',
      tonifier: 'Un corps plus tonique dès le',
      muscle: 'Tes premiers muscles visibles dès le',
    })[String(a.focus)] ?? 'Tu retrouves la forme dès le',
  simulate: (a, start) =>
    simulateComeback(
      {
        inactivity: str<ComebackInactivity>(a, 'inactivity'),
        focus: str<ComebackFocus>(a, 'focus'),
        sessionsPerWeek: num(a, 'sessions'),
        minutes: num(a, 'minutes'),
      },
      start,
    ),
  features: [
    { catalogId: 'templates-limited', icon: 'library', title: 'Séances prêtes à lancer', text: 'Choisis un modèle, l’app te guide exercice par exercice.' },
    { catalogId: 'exercise-library', icon: 'sparkles', title: 'Chaque exercice expliqué', text: 'Démonstrations et consignes pour bien faire le mouvement.' },
    { catalogId: 'workout-streak', icon: 'flame', title: 'Ta série d’entraînement', text: 'Tu vois ta régularité grimper : ne casse pas la chaîne.' },
    { catalogId: 'badges', icon: 'medal', title: 'Médailles à débloquer', text: 'Des étapes concrètes pour rester motivé.' },
    { catalogId: 'friends-motivation', icon: 'friends', title: 'Amis et encouragements', text: 'Suis la série de tes proches et envoie-leur un encouragement.' },
    { catalogId: 'templates-unlimited', icon: 'library', title: 'Tous les modèles de séance', text: 'Varie les séances autant que tu veux.' },
  ],
  calculating: ['Ton point de départ', 'Ta courbe de reprise', 'Les étapes jusqu’à la forme'],
}

export const RESOLUTION_CAMPAIGNS: Record<ResolutionCampaignSlug, ResolutionCampaign> = {
  'perte-de-poids': WEIGHT_LOSS,
  force: STRENGTH,
  reprise: COMEBACK,
}

export function getResolutionCampaign(slug: ResolutionCampaignSlug): ResolutionCampaign {
  return RESOLUTION_CAMPAIGNS[slug]
}

/** Valeur bornée [min, max] et arrondie au pas de l'étape (sans résidu flottant). */
export function clampStepValue(step: FunnelNumberStep, value: number) {
  const rounded = Math.round(value / step.step) * step.step
  return Math.min(step.max, Math.max(step.min, Math.round(rounded * 10) / 10))
}

/** Valeur valide pour une étape, sinon `undefined`. */
export function sanitizeStepValue(step: FunnelStep, raw: unknown): string | number | undefined {
  if (step.kind === 'choice') {
    const value = String(raw)
    return step.options.some((option) => option.value === value) ? value : undefined
  }
  const value = Number(String(raw).replace(',', '.'))
  return Number.isFinite(value) ? clampStepValue(step, value) : undefined
}

/**
 * Réponses préremplies depuis l'URL du short (`?kg=10&mouvement=squat`) : seules les clés
 * déclarées par la campagne et les valeurs valides sont reprises.
 */
export function presetAnswersFromSearch(
  campaign: ResolutionCampaign,
  search: Record<string, unknown>,
): ResolutionAnswers {
  const answers: ResolutionAnswers = {}
  for (const [param, key] of Object.entries(campaign.searchKeys)) {
    if (search[param] == null) continue
    const step = campaign.steps.find((s) => s.key === key)
    if (!step) continue
    const value = sanitizeStepValue(step, search[param])
    if (value !== undefined) answers[key] = value
  }
  return answers
}

/** Valeur affichée par défaut sur une étape (réponse existante, sinon valeur par défaut). */
export function initialStepValue(step: FunnelStep, answers: ResolutionAnswers) {
  const existing = answers[step.key]
  if (existing !== undefined) return existing
  return step.kind === 'number' ? step.defaultValue : undefined
}

/**
 * Le titre d'accroche suit la valeur passée dans l'URL du réel (`?kg=20` → « +20 kg… »)
 * pour que la landing reprenne exactement la question entendue.
 */
export function campaignTitle(campaign: ResolutionCampaign, preset: ResolutionAnswers) {
  if (campaign.slug === 'force' && preset.gainKg != null) {
    const lift = STRENGTH_LIFT_LABELS[(preset.lift as StrengthLift) ?? 'bench'] ?? 'Développé couché'
    return `+${preset.gainKg} kg au ${lift.toLowerCase()} : en combien de temps ?`
  }
  if (campaign.slug === 'perte-de-poids' && preset.lossKg != null) {
    return `Perdre ${preset.lossKg} kg : en combien de temps ?`
  }
  return campaign.title
}

/**
 * `validateSearch` des landings : paramètres texte / nombre seulement (préremplissage + UTM),
 * le reste est ignoré.
 */
export function validateResolutionSearch(
  search: Record<string, unknown>,
): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const [key, value] of Object.entries(search)) {
    // Les nombres restent des nombres : sinon le routeur réécrit `?kg=8` en `?kg="8"`.
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = value
    else if (typeof value === 'string') out[key] = value.slice(0, 80)
  }
  return out
}

export function isPremiumCampaignFeature(feature: CampaignFeature) {
  return feature.catalogId ? getCatalogFeature(feature.catalogId)?.tier === 'premium' : false
}

/** Gratuites d'abord : la promesse « gratuit » reste en tête, Premium en bonus. */
export function sortCampaignFeatures(features: CampaignFeature[]) {
  return [...features].sort(
    (a, b) => Number(isPremiumCampaignFeature(a)) - Number(isPremiumCampaignFeature(b)),
  )
}
