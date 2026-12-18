/**
 * Premier lancement de l'espace coach : état du portefeuille (aucun client, invitations
 * en attente, clients actifs) déduit des données déjà chargées, et textes des écrans vides.
 * Aucune donnée stockée : tout se déduit des relations `coach_clients`.
 */

export type CoachPortfolioState = 'loading' | 'error' | 'empty' | 'pending' | 'active'

export function coachPortfolioState({
  loading,
  error,
  activeClients,
  pendingInvites,
}: {
  loading: boolean
  error: unknown
  activeClients: number
  pendingInvites: number
}): CoachPortfolioState {
  if (loading) return 'loading'
  if (error) return 'error'
  if (activeClients > 0) return 'active'
  return pendingInvites > 0 ? 'pending' : 'empty'
}

/** Aucun client actif : les chiffres, graphiques et listes d'activité seraient vides. */
export function isFirstRunState(state: CoachPortfolioState): state is 'empty' | 'pending' {
  return state === 'empty' || state === 'pending'
}

export type FirstRunCopy = { title: string; body: string; actionLabel: string }

/** Tableau de bord sans client actif : quoi faire maintenant. */
export function dashboardFirstRunCopy(state: 'empty' | 'pending', pendingInvites = 0): FirstRunCopy {
  if (state === 'pending') {
    return {
      title: `${Math.max(1, pendingInvites)} invitation${pendingInvites > 1 ? 's' : ''} en attente`,
      body:
        'Dès qu’un client accepte, son suivi apparaît ici. S’il n’a pas reçu l’email, transmettez-lui le code d’invitation affiché dans la liste des clients.',
      actionLabel: 'Voir les invitations',
    }
  }
  return {
    title: 'Aucun client pour l’instant',
    body:
      'Invitez un premier athlète avec son email : il reçoit un lien pour vous rejoindre. Un code d’invitation s’affiche aussi, à lui transmettre s’il utilise une autre adresse.',
    actionLabel: 'Inviter un client',
  }
}

/** Statistiques sans client actif : pas de chiffres à zéro ni de graphique vide. */
export function analyticsFirstRunCopy(state: 'empty' | 'pending'): FirstRunCopy {
  return {
    title: 'Pas encore de données',
    body:
      state === 'pending'
        ? 'Vos statistiques se rempliront dès qu’un client invité aura accepté votre invitation et enregistré ses premières séances.'
        : 'Vos statistiques se rempliront dès qu’un client aura rejoint votre espace et enregistré ses premières séances.',
    actionLabel: state === 'pending' ? 'Voir les invitations' : 'Inviter un client',
  }
}

/** Page Programmes sans programme ni modèle : par quoi commencer. */
export function programsFirstRunCopy(hasClients: boolean): FirstRunCopy {
  return {
    title: 'Votre premier programme',
    body: hasClients
      ? 'Commencez par un modèle de séance réutilisable, puis construisez un programme de plusieurs semaines et attribuez-le à un client.'
      : 'Commencez par un modèle de séance réutilisable, puis construisez un programme de plusieurs semaines : vous l’attribuerez à un client dès qu’il vous aura rejoint.',
    actionLabel: 'Créer un modèle de séance',
  }
}

/** Ni programme (brouillons compris) ni modèle de séance, une fois tout chargé. */
export function isProgramsFirstRun({
  loading,
  error,
  programCount,
  templateCount,
}: {
  loading: boolean
  error: unknown
  programCount: number
  templateCount: number
}): boolean {
  return !loading && !error && programCount === 0 && templateCount === 0
}
