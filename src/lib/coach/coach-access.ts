import type { Profile, ProfileRole } from '@/lib/graphql/operations'
import { isCoachProfile } from '@/lib/profile/roles'

/** Landing de conversion coach — page du site vitrine, pas de l'app. */
export const COACH_LANDING_PATH = '/pour-les-coachs'

/**
 * Redirection du `beforeLoad` de `/coach` : `null` = accès ERP autorisé.
 * Visiteur ou compte non-coach → landing du site (pas le login).
 */
export function coachSectionRedirect({
  hasSession,
  profile,
  activate = false,
}: {
  hasSession: boolean
  profile: Pick<Profile, 'role'> | null | undefined
  /** Intention d'activation (`?activate=1`) : landing CTA, Réglages « Activer ». */
  activate?: boolean
}): typeof COACH_LANDING_PATH | typeof COACH_WELCOME_PATH | null {
  if (hasSession && isCoachProfile(profile)) return null
  if (hasSession && activate && profile) return COACH_WELCOME_PATH
  return COACH_LANDING_PATH
}

/** Onboarding coach plein écran (hors layout ERP). */
export const COACH_WELCOME_PATH = '/coach/bienvenue'
/** Lien d'activation : `/coach` redirige un non-coach connecté vers l'onboarding. */
export const COACH_ACTIVATION_PATH = '/coach?activate=1'

export function hasActivationIntent(search: unknown): boolean {
  if (!search || typeof search !== 'object') return false
  const value = (search as Record<string, unknown>).activate
  return value === 1 || value === '1' || value === true || value === 'true'
}

/**
 * Garde de `/coach/bienvenue` (session déjà vérifiée) :
 * coach dont l'onboarding est terminé → ERP ; sinon onboarding (athlète qui active,
 * ou coach existant qui complète son profil depuis le bandeau).
 */
export function coachWelcomeRedirect({
  profile,
  onboardingCompletedAt,
}: {
  profile: Pick<Profile, 'role'> | null | undefined
  onboardingCompletedAt: string | null | undefined
}): '/coach' | null {
  if (isCoachProfile(profile) && onboardingCompletedAt) return '/coach'
  return null
}

/**
 * Ce que le layout `/coach` doit afficher (filet côté client, ex. rôle changé en cours de
 * session).
 * - `loading` : profil pas encore chargé — ne jamais monter l'ERP « par défaut ».
 * - `granted` : coach / both / admin → ERP.
 * - `landing` : visiteur non connecté, ou tout autre compte (athlete, profil absent ou en
 *   erreur) → redirection vers la landing du site.
 */
export type CoachAccess = 'loading' | 'granted' | 'landing'

export function resolveCoachAccess({
  isAuthenticated,
  profile,
  isLoading,
}: {
  isAuthenticated: boolean
  profile: Pick<Profile, 'role'> | null | undefined
  isLoading: boolean
}): CoachAccess {
  if (isAuthenticated && isCoachProfile(profile)) return 'granted'
  if (isLoading && !profile) return 'loading'
  return 'landing'
}

/**
 * Rôle à poser quand un athlète active l'espace coach : `both` garde l'accès à `/app`
 * (ses propres séances) en plus de l'ERP.
 */
export function coachActivationRole(
  current: ProfileRole | null | undefined,
): Exclude<ProfileRole, 'admin'> | null {
  if (current === 'admin' || current === 'coach' || current === 'both') return null
  return 'both'
}

/** P2-05 : refus serveur du passage coach → athlète avec clients actifs. */
export const COACH_DOWNGRADE_BLOCKED_MESSAGE =
  'Archivez vos clients actifs avant de quitter l’espace coach : leurs programmes en cours seront clôturés.'

export function isCoachDowngradeBlockedError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return message.includes('coach_has_active_clients')
}

export const COACH_HAS_GROUP_CLASSES_MESSAGE =
  'Vous avez des cours à venir. Annulez-les depuis la page Cours avant de repasser en athlète.'

export function hasUpcomingGroupClassesError(error: unknown) {
  return (error instanceof Error ? error.message : String(error ?? '')).includes('coach_has_group_classes')
}

/** Garde-fou côté client avant de proposer le retour en athlète seul. */
export function canLeaveCoachRole(activeClientCount: number) {
  return activeClientCount === 0
}

/**
 * P2-05 — état du bouton « Repasser en athlète seul » (paramètres du compte).
 * `hidden` : pas coach (ou admin, rôle géré ailleurs) ; `loading` : clients pas
 * encore chargés ; `blocked` : clients actifs (le trigger serveur refuserait).
 */
export type CoachLeaveState = 'hidden' | 'loading' | 'blocked' | 'allowed'

export function coachLeaveState(
  role: ProfileRole | null | undefined,
  activeClientCount: number | null,
): CoachLeaveState {
  if (role !== 'coach' && role !== 'both') return 'hidden'
  if (activeClientCount == null) return 'loading'
  return canLeaveCoachRole(activeClientCount) ? 'allowed' : 'blocked'
}
