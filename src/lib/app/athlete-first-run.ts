/**
 * Premier lancement côté athlète : états vides déduits des données déjà chargées (aucune
 * donnée stockée) et textes des écrans vides. Règle : pas de compteur à 0 ni de graphique
 * vide ; à la place, quoi faire et l'action suivante.
 */

/** Aucune séance terminée, une fois la dernière séance chargée sans erreur. */
export function hasNeverTrained({
  loading,
  error,
  lastWorkout,
}: {
  loading: boolean
  error: unknown
  lastWorkout: unknown
}): boolean {
  return !loading && !error && lastWorkout == null
}

/**
 * Quota du plan Gratuit à côté de « Mes modèles » : « (2/6) », « (6/6, 1 gelé) ».
 * Rien tant qu'aucun modèle n'existe (« 0/6 » n'apprend rien) ni en Premium.
 */
export function templateQuotaLabel({
  unlimited,
  used,
  max,
  frozen,
}: {
  unlimited: boolean
  used: number
  max: number
  frozen: number
}): string | null {
  if (unlimited || (used === 0 && frozen === 0)) return null
  const frozenPart = frozen > 0 ? `, ${frozen} gelé${frozen > 1 ? 's' : ''}` : ''
  return `(${used}/${max}${frozenPart})`
}

/** Compteur de l'historique : « 12 », « 20+ » ; rien quand il n'y a encore aucune séance. */
export function historyCountLabel(count: number, hasNextPage: boolean): string | null {
  if (count === 0 && !hasNextPage) return null
  return hasNextPage ? `${count}+` : String(count)
}

/** Séries (sport, diète) : affichées seulement quand au moins l'une a démarré. */
export function shouldShowStreaks({
  workoutStreak,
  nutritionStreak,
}: {
  workoutStreak: number
  nutritionStreak: number
}): boolean {
  return workoutStreak > 0 || nutritionStreak > 0
}

export type EmptyCopy = { title: string; body: string }

/** Onglet Stats sans aucune séance : pas de chiffres à 0 ni de graphique vide. */
export const STATS_FIRST_RUN_COPY: EmptyCopy = {
  title: 'Pas encore de statistiques',
  body:
    'Terminez une première séance : volume, zones musculaires travaillées et records s’afficheront ici. Vous avez déjà un historique ailleurs ? Importez-le depuis Hevy ou Strong.',
}

/** Diète sans objectifs configurés (assistant fermé). */
export const DIET_FIRST_RUN_COPY: EmptyCopy = {
  title: 'Configurez votre diète',
  body:
    'Indiquez votre profil et votre objectif : calories et macros sont calculées pour vous, en une minute. Vous pourrez ensuite ajouter vos repas.',
}

/** Objectif poids non défini. */
export const GOALS_FIRST_RUN_COPY: EmptyCopy = {
  title: 'Aucun objectif défini',
  body:
    'Fixez un poids cible et un rythme : vous suivrez ensuite vos pesées, votre courbe et une estimation de la date d’arrivée.',
}

/** Historique vide. */
export const HISTORY_EMPTY_COPY: EmptyCopy = {
  title: 'Aucune séance terminée',
  body:
    'Vos séances terminées apparaîtront ici avec vos records. Démarrez-en une, ou importez votre historique Hevy ou Strong.',
}

/** « Mes modèles » vide. */
export const TEMPLATES_EMPTY_COPY: EmptyCopy = {
  title: 'Aucun modèle pour le moment',
  body:
    'Créez une séance réutilisable, ajoutez une séance officielle depuis le catalogue ou importez vos modèles.',
}

/** Fil vide : inviter un ami d'abord s'il n'y en a pas, sinon publier une séance. */
export function feedEmptyCopy(hasFriends: boolean): EmptyCopy & { action: 'invite' | 'workout' } {
  if (!hasFriends) {
    return {
      title: 'Votre fil est vide',
      body:
        'Ajoutez un ami avec son email ou votre code ami : vous verrez ici ses séances publiées, et il verra celles que vous partagez avec « Publier dans mon fil ».',
      action: 'invite',
    }
  }
  return {
    title: 'Votre fil est vide',
    body:
      'Terminez une séance puis choisissez « Publier dans mon fil » : vos amis la verront ici, et vous verrez les leurs.',
    action: 'workout',
  }
}
