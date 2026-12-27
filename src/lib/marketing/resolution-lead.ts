import type { ProfileOnboardingFormData } from '@/lib/onboarding/profile-form'
import type {
  ResolutionAnswers,
  ResolutionCampaignSlug,
} from '@/lib/marketing/resolution-campaigns'

/**
 * Résultat d'un simulateur `/objectif/*` gardé dans le navigateur jusqu'à l'inscription :
 * il part dans les métadonnées du compte (attribution de campagne) et préremplit le profil.
 */
export type ResolutionLead = {
  campaign: ResolutionCampaignSlug
  answers: ResolutionAnswers
  weeks: number
  /** Date d'objectif simulée (`yyyy-MM-dd`). */
  targetDate: string
  utm: Record<string, string>
  createdAt: number
}

const LEAD_KEY = 'rcoach-resolution-lead'
export const RESOLUTION_LEAD_TTL_MS = 30 * 24 * 60 * 60 * 1000
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const

/** Paramètres UTM du lien de la vidéo (texte court, bornés). */
export function extractUtm(search: Record<string, unknown>): Record<string, string> {
  const utm: Record<string, string> = {}
  for (const key of UTM_KEYS) {
    const value = search[key]
    if (typeof value === 'string' && value.trim()) {
      utm[key] = value.trim().slice(0, 80)
    }
  }
  return utm
}

export function storeResolutionLead(lead: ResolutionLead): void {
  try {
    localStorage.setItem(LEAD_KEY, JSON.stringify(lead))
  } catch {
    // stockage indisponible (navigation privée) : le parcours reste utilisable
  }
}

export function readResolutionLead(now = Date.now()): ResolutionLead | null {
  try {
    const raw = localStorage.getItem(LEAD_KEY)
    if (!raw) return null
    const lead = JSON.parse(raw) as ResolutionLead
    if (!lead?.campaign || typeof lead.createdAt !== 'number') return null
    if (now - lead.createdAt > RESOLUTION_LEAD_TTL_MS) {
      localStorage.removeItem(LEAD_KEY)
      return null
    }
    return lead
  } catch {
    return null
  }
}

export function clearResolutionLead(): void {
  try {
    localStorage.removeItem(LEAD_KEY)
  } catch {
    // ignore
  }
}

/** Métadonnées d'inscription Nhost (`auth.users.metadata`) : campagne, UTM, simulation. */
export function buildResolutionSignupMetadata(lead: ResolutionLead | null) {
  if (!lead) return undefined
  return {
    acquisition: {
      campaign: `resolution-${lead.campaign}`,
      ...lead.utm,
      simulation: lead.answers,
      simulated_weeks: lead.weeks,
      simulated_target_date: lead.targetDate,
    },
  }
}

/**
 * Variante Google : les métadonnées voyagent dans l'URL d'OAuth (journaux serveur), donc
 * campagne et UTM seulement — pas les réponses (poids, charges).
 */
export function buildResolutionOAuthMetadata(lead: ResolutionLead | null) {
  if (!lead) return undefined
  return {
    acquisition: {
      campaign: `resolution-${lead.campaign}`,
      ...lead.utm,
      simulated_weeks: lead.weeks,
    },
  }
}

/**
 * Le poids saisi dans le simulateur préremplit l'étape profil de l'onboarding (si vide) :
 * une question de moins après l'inscription.
 */
export function prefillOnboardingFromLead(
  form: ProfileOnboardingFormData,
  lead: ResolutionLead | null,
): ProfileOnboardingFormData {
  if (!lead || lead.campaign !== 'perte-de-poids' || form.weightKg.trim() !== '') {
    return form
  }
  const weight = Number(lead.answers.currentKg)
  if (!Number.isFinite(weight) || weight <= 0) return form
  return { ...form, weightKg: String(weight) }
}
