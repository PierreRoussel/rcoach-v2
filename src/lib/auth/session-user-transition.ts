/**
 * Détecte la perte ou le changement d'utilisateur de session (expiration, échec de
 * refresh, déconnexion ou connexion d'un autre compte dans un autre onglet) pour
 * purger les données locales du compte précédent (RS-P1-02).
 *
 * Le premier état observé (démarrage) ne déclenche rien ; seule une transition
 * depuis un utilisateur connu vers `null` ou vers un autre utilisateur le fait.
 */
export function createSessionUserTransitionTracker(
  onPreviousUserGone: (previousUserId: string) => void,
) {
  let previous: string | null | undefined

  return (nextUserId: string | null) => {
    if (previous && previous !== nextUserId) {
      onPreviousUserGone(previous)
    }
    previous = nextUserId
  }
}
