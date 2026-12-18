import { isOfflineLikeError } from '@/lib/graphql/nutrition-mutation-policy'

export type RouteErrorKind = 'chunk' | 'offline' | 'generic'

/** Accueil de la section courante, pour le bouton « Retour à l'accueil ». */
export function resolveErrorHomeTarget(
  pathname: string,
  isAndroidShell = false,
): '/' | '/app' | '/coach' {
  if (pathname === '/coach' || pathname.startsWith('/coach/')) {
    return '/coach'
  }
  if (isAndroidShell || pathname === '/app' || pathname.startsWith('/app/')) {
    return '/app'
  }
  return '/'
}

function messageOf(error: unknown) {
  if (error instanceof Error) {
    return `${error.name} ${error.message}`.toLowerCase()
  }
  return String(error ?? '').toLowerCase()
}

/**
 * Module JS ou CSS de route introuvable après un déploiement (ancien onglet) : un
 * rechargement suffit. Vite lève « Unable to preload CSS » pour une feuille de route
 * disparue (revue F5).
 */
export function isChunkLoadError(error: unknown) {
  const message = messageOf(error)
  return (
    message.includes('failed to fetch dynamically imported module') ||
    message.includes('unable to preload css') ||
    message.includes('error loading dynamically imported module') ||
    message.includes('importing a module script failed') ||
    message.includes('chunkloaderror')
  )
}

export function classifyRouteError(error: unknown): RouteErrorKind {
  if (isChunkLoadError(error)) {
    return 'chunk'
  }
  if (isOfflineLikeError(error)) {
    return 'offline'
  }
  return 'generic'
}

export const ROUTE_ERROR_COPY: Record<
  RouteErrorKind,
  { title: string; description: string; retryLabel: string }
> = {
  chunk: {
    title: 'Une mise à jour est disponible',
    description: "L'application a été mise à jour. Rechargez la page pour continuer.",
    retryLabel: 'Recharger',
  },
  offline: {
    title: 'Connexion impossible',
    description: 'Vérifiez votre connexion réseau, puis réessayez.',
    retryLabel: 'Réessayer',
  },
  generic: {
    title: 'Un problème est survenu',
    description:
      "Cette page n'a pas pu s'afficher. Réessayez ; si le problème persiste, revenez à l'accueil.",
    retryLabel: 'Réessayer',
  },
}
