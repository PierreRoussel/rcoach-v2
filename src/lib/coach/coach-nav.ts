/**
 * Navigation de l'espace coach, partagée par la sidebar desktop et `CoachBottomNav`
 * (mêmes libellés, mêmes destinations).
 */
export type CoachNavItemId =
  | 'dashboard'
  | 'clients'
  | 'programs'
  | 'analytics'
  | 'admin'
  | 'renames'

export type CoachNavItem = {
  id: CoachNavItemId
  to: string
  label: string
  /** Libellé court pour la barre du bas (360 px). */
  shortLabel: string
}

export const COACH_NAV_ITEMS: readonly CoachNavItem[] = [
  { id: 'dashboard', to: '/coach', label: 'Tableau de bord', shortLabel: 'Accueil' },
  { id: 'clients', to: '/coach/clients', label: 'Clients', shortLabel: 'Clients' },
  { id: 'programs', to: '/coach/programs', label: 'Programmes', shortLabel: 'Programmes' },
  { id: 'analytics', to: '/coach/analytics', label: 'Statistiques', shortLabel: 'Statistiques' },
]

/** Desktop : les deux pages admin ont chacune leur entrée. */
export const COACH_ADMIN_NAV_ITEMS: readonly CoachNavItem[] = [
  { id: 'admin', to: '/coach/admin', label: 'Tableau de bord admin', shortLabel: 'Admin' },
  {
    id: 'renames',
    to: '/coach/validate-product-renames',
    label: 'Renommages produit',
    shortLabel: 'Renommages',
  },
]

/** Mobile : un seul onglet « Admin » (la page admin mène aux renommages). */
export const COACH_ADMIN_MOBILE_NAV_ITEM: CoachNavItem = COACH_ADMIN_NAV_ITEMS[0]

function stripQuery(pathname: string) {
  return (pathname.split('?')[0] ?? pathname).replace(/\/+$/, '') || '/'
}

/**
 * Entrée active pour un chemin. `mergedAdmin` : l'onglet « Admin » mobile couvre aussi
 * les renommages produit.
 */
export function isCoachNavItemActive(
  pathname: string,
  id: CoachNavItemId,
  options: { mergedAdmin?: boolean } = {},
): boolean {
  const path = stripQuery(pathname)
  const under = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`)

  switch (id) {
    case 'dashboard':
      return path === '/coach'
    case 'clients':
      return under('/coach/clients')
    case 'programs':
      return under('/coach/programs') || under('/coach/prescriptions')
    case 'analytics':
      return under('/coach/analytics')
    case 'admin':
      return (
        under('/coach/admin') ||
        Boolean(options.mergedAdmin && under('/coach/validate-product-renames'))
      )
    case 'renames':
      return under('/coach/validate-product-renames')
  }
}

/** Titre d'onglet propre à chaque page coach (WCAG 2.4.2) : « Clients · Espace coach — RCoach ». */
export function coachDocumentTitle(pageTitle: string | null | undefined, siteName = 'RCoach'): string {
  const page = pageTitle?.trim()
  return page ? `${page} · Espace coach — ${siteName}` : `Espace coach — ${siteName}`
}
