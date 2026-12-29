import { isOfflineLikeError } from '@/lib/graphql/nutrition-mutation-policy'
import { describeActionError } from '@/lib/ui/query-error'
import type { BlockedSession } from '@/lib/group-class/types'

/** Refus prévus par les fonctions SQL : Hasura masque le texte des exceptions, le code est donc renvoyé. */
const MESSAGES: Record<string, string> = {
  not_deployed: 'Les cours arrivent bientôt. Réessaie dans quelques minutes.',
  not_authenticated: 'Reconnecte-toi pour continuer.',
  not_available: "Les cours ne sont pas encore ouverts pour ce compte.",
  not_found: 'Introuvable. Actualise la page.',
  title_required: 'Le titre est obligatoire.',
  invalid_duration: 'La durée doit être comprise entre 15 min et 4 h.',
  invalid_capacity: 'Le nombre de places doit être compris entre 1 et 200.',
  invalid_url: 'Le lien doit commencer par https://.',
  invalid_payment_url: 'Le lien de paiement doit commencer par https://.',
  invalid_input: 'Une information n’est pas valable. Vérifie le formulaire.',
  invalid_dates: 'Les dates ne sont pas valables.',
  invalid_time_zone: 'Le fuseau horaire n’est pas reconnu.',
  too_many_dates: '26 séances au plus par publication.',
  too_many_sessions: '200 séances à venir au plus. Attends que certaines soient passées.',
  date_in_past: 'Choisis une date à venir.',
  date_too_far: 'Une séance ne peut pas être prévue à plus de 18 mois.',
  date_exists: 'Une séance existe déjà à l’une de ces dates.',
  archived: 'Ce cours est archivé.',
  capacity_too_low: 'Des séances ont déjà plus d’inscrits.',
  already_cancelled: 'Cette séance est déjà annulée.',
  session_over: 'Cette séance est terminée.',
  session_started: 'Le cours a commencé.',
  session_cancelled: 'Cette séance est annulée.',
  invalid_link: 'Ce lien n’est plus valable.',
  own_class: 'Tu ne peux pas réserver ton propre cours.',
  clients_only: 'Ce cours est réservé aux clients du coach.',
  rate_limited: 'Trop d’essais en peu de temps. Réessaie dans une heure.',
  profile_missing: 'Ton compte n’est pas encore prêt. Réessaie dans un instant.',
  not_open_yet: 'C’est encore trop tôt.',
  closed: 'Le délai est dépassé.',
  already_answered: 'Le coach a déjà fait l’appel.',
  live_not_available: 'Le live dans RCoach n’est pas ouvert pour ce compte.',
  live_capacity: 'Un live accueille 50 personnes au plus.',
  live_closed: 'Le live est fermé.',
  live_unavailable: 'Le live est indisponible pour le moment.',
  live_failed: 'Le live ne répond pas. Réessaie.',
  video_failed: 'La vidéo ne répond pas. Réessaie.',
  rules_required: 'Accepte les règles du live pour entrer.',
  not_allowed: 'Action impossible pour le moment.',
  full: 'Le cours est complet.',
  name_required: 'Indique ton prénom.',
  invalid_email: 'Cette adresse email n’est pas valable.',
  account_required: 'Ce cours demande un compte RCoach.',
  guest_refused: 'Le coach a retiré cette réservation.',
  arrivals_closed: 'Le coach n’accepte plus de nouvelles arrivées.',
  refused: 'Ce QR code ne marche pas pour toi.',
  outside_window: 'Le QR code marche de 30 min avant le cours jusqu’à la fin.',
  coach_not_found: 'Aucun compte coach avec cet email.',
  forbidden: 'Réservé à l’administrateur.',
}

/** Le cockpit vouvoie : seuls ces messages changent. */
const COACH_MESSAGES: Record<string, string> = {
  not_deployed: 'Les cours arrivent bientôt. Réessayez dans quelques minutes.',
  not_authenticated: 'Reconnectez-vous pour continuer.',
  not_found: 'Introuvable. Actualisez la page.',
  invalid_input: 'Une information n’est pas valable. Vérifiez le formulaire.',
  date_in_past: 'Choisissez une date à venir.',
  too_many_sessions: '200 séances à venir au plus. Attendez que certaines soient passées.',
  not_open_yet: 'L’appel ouvre 30 min avant le cours.',
  live_not_available: 'Le live est inclus dans Coach Pro.',
  live_unavailable: 'Le live est indisponible. Utilisez un lien de secours.',
  live_failed: 'Le live ne répond pas. Réessayez.',
  video_failed: 'La vidéo ne répond pas. Réessayez.',
  full: 'Il n’y a plus de place dans ce cours.',
  closed: 'L’appel est clos depuis plus de 48 h.',
}

export class GroupClassError extends Error {
  readonly code: string
  readonly sessions: BlockedSession[]

  constructor(code: string, sessions: BlockedSession[] = []) {
    super(MESSAGES[code] ?? 'Action impossible pour le moment.')
    this.name = 'GroupClassError'
    this.code = code
    this.sessions = sessions
  }
}

/** Message d'un échec pour l'app (tutoiement). */
export function describeClassError(error: unknown): string {
  if (error instanceof GroupClassError) return error.message
  if (isOfflineLikeError(error)) return 'Connexion impossible. Vérifie ton réseau, puis réessaie.'
  return 'Action impossible pour le moment. Réessaie.'
}

/** Même échec, formulé pour le cockpit (vouvoiement). */
export function describeCoachError(error: unknown): string {
  if (error instanceof GroupClassError) return COACH_MESSAGES[error.code] ?? error.message
  return describeActionError(error, 'Action impossible pour le moment. Réessayez.')
}
