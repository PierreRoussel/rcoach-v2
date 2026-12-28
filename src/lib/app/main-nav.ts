/** Onglets de la navigation basse athlète (`AppBottomNav`), dans l'ordre d'affichage. */
export const MAIN_NAV_ITEMS = [
  { id: 'home', to: '/app', label: 'Home' },
  { id: 'sessions', to: '/app/sessions', label: 'Séances' },
  { id: 'diet', to: '/app/diet', label: 'Diète' },
  { id: 'social', to: '/app/friends', label: 'Social' },
] as const

export type MainNavItem = (typeof MAIN_NAV_ITEMS)[number]
export type MainNavItemId = MainNavItem['id']

function stripQuery(pathname: string) {
  return pathname.split('?')[0] ?? pathname
}

/**
 * Onglet actif pour un chemin. Le profil (ouvert depuis l'avatar) n'appartient à aucun
 * onglet : aucun n'est alors mis en avant.
 */
export function isMainNavItemActive(pathname: string, id: MainNavItemId): boolean {
  const path = stripQuery(pathname)

  switch (id) {
    case 'home':
      return path === '/app' || path === '/app/'
    case 'sessions':
      return ['/app/sessions', '/app/stats', '/app/week-recap'].some((root) => path.startsWith(root))
    case 'diet':
      return path.startsWith('/app/diet')
    case 'social':
      return path.startsWith('/app/friends')
  }
}

export function getActiveMainNavItemId(pathname: string): MainNavItemId | null {
  return MAIN_NAV_ITEMS.find((item) => isMainNavItemActive(pathname, item.id))?.id ?? null
}

/** Page racine de l'onglet Social (porte son propre en-tête, contrairement à la fiche ami). */
export function isSocialHomePath(pathname: string): boolean {
  return /^\/app\/friends\/?$/.test(stripQuery(pathname))
}

export type SocialTab = 'fil' | 'cercle'

export const SOCIAL_TABS: Array<{ value: SocialTab; label: string }> = [
  { value: 'fil', label: 'Fil' },
  { value: 'cercle', label: 'Mon cercle' },
]

/** Onglet de la page Social depuis `?tab=` — le fil par défaut. */
export function parseSocialTab(value: unknown): SocialTab {
  return value === 'cercle' ? 'cercle' : 'fil'
}
