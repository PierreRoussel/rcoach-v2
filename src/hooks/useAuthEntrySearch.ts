import { useRouterState } from '@tanstack/react-router'

import { authEntrySearch } from '@/lib/auth/post-auth-redirect'

/**
 * `search` des liens Connexion / Inscription : l'intention de retour est déduite de la page
 * courante (ex. landing coach → `/coach`), pour atterrir au bon endroit après connexion.
 */
export function useAuthEntrySearch(): { returnTo?: string } {
  const href = useRouterState({ select: (state) => state.location.href })
  return authEntrySearch(href)
}
