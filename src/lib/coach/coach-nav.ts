/**
 * Navigation de l'espace coach, partagée par la sidebar desktop et `CoachBottomNav`
 * (mêmes libellés, mêmes destinations).
 */
export type CoachNavItemId =
  | 'dashboard'
  | 'activity'
  | 'clients'
  | 'reviews'
  | 'programs'
  | 'classes'
  | 'analytics'
  | 'admin'
  | 'renames'
  | 'roadmap'

export type CoachNavItem = {
  id: CoachNavItemId
  to: string
  label: string
  /** Libellé court pour la barre du bas (360 px). */
  shortLabel: string
  /**
   * Absent de la barre du bas (4 onglets à 360 px) : la page reste accessible
   * depuis l'onglet indiqué, qui est marqué actif sur ses pages.
   */
  mobileParent?: CoachNavItemId
}

export const COACH_NAV_ITEMS: readonly CoachNavItem[] = [
  { id: 'dashboard', to: '/coach', label: 'Tableau de bord', shortLabel: 'Accueil' },
  {
    id: 'activity',
    to: '/coach/activity',
    label: 'Fil d’actualité',
    shortLabel: 'Fil',
    mobileParent: 'dashboard',
  },
  { id: 'clients', to: '/coach/clients', label: 'Clients', shortLabel: 'Clients' },
  {
    id: 'reviews',
    to: '/coach/reviews',
    label: 'Bilans de la semaine',
    shortLabel: 'Bilans',
    mobileParent: 'clients',
  },
  { id: 'programs', to: '/coach/programs', label: 'Programmes', shortLabel: 'Programmes' },
  {
    id: 'classes',
    to: '/coach/classes',
    label: 'Cours',
    shortLabel: 'Cours',
    mobileParent: 'programs',
  },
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
  {
    id: 'roadmap',
    to: '/coach/roadmap-moderation',
    label: 'Roadmap : idées et bugs',
    shortLabel: 'Roadmap',
  },
]

/** Onglets de la barre du bas : sans les entrées rattachées à un onglet parent. */
export const COACH_MOBILE_NAV_ITEMS: readonly CoachNavItem[] = COACH_NAV_ITEMS.filter((item) => !item.mobileParent)

/** Mobile : un seul onglet « Admin » (la page admin mène aux renommages). */
export const COACH_ADMIN_MOBILE_NAV_ITEM: CoachNavItem = COACH_ADMIN_NAV_ITEMS[0]

function stripQuery(pathname: string) {
  return (pathname.split('?')[0] ?? pathname).replace(/\/+$/, '') || '/'
}

/**
 * Entrée active pour un chemin. `mergedAdmin` (barre du bas) : l'onglet « Admin » couvre
 * aussi les renommages produit, « Clients » les bilans de la semaine, « Accueil » le fil d'actualité,
 * « Programmes » les cours.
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
      return path === '/coach' || Boolean(options.mergedAdmin && under('/coach/activity'))
    case 'activity':
      return under('/coach/activity')
    case 'clients':
      return under('/coach/clients') || Boolean(options.mergedAdmin && under('/coach/reviews'))
    case 'reviews':
      return under('/coach/reviews')
    case 'programs':
      return (
        under('/coach/programs') ||
        under('/coach/prescriptions') ||
        Boolean(options.mergedAdmin && under('/coach/classes'))
      )
    case 'classes':
      return under('/coach/classes')
    case 'analytics':
      return under('/coach/analytics')
    case 'admin':
      return (
        under('/coach/admin') ||
        Boolean(
          options.mergedAdmin &&
            (under('/coach/validate-product-renames') || under('/coach/roadmap-moderation')),
        )
      )
    case 'renames':
      return under('/coach/validate-product-renames')
    case 'roadmap':
      return under('/coach/roadmap-moderation')
  }
}

/** Titre d'onglet propre à chaque page coach (WCAG 2.4.2) : « Clients · Espace coach — RCoach ». */
export function coachDocumentTitle(pageTitle: string | null | undefined, siteName = 'RCoach'): string {
  const page = pageTitle?.trim()
  return page ? `${page} · Espace coach — ${siteName}` : `Espace coach — ${siteName}`
}
