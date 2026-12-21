/** Chemin prérendu en `dist/404.html`, servi par Cloudflare Pages avec le statut 404. */
export const NOT_FOUND_PATH = '/404'

export const NOT_FOUND_LINKS = [
  { to: '/exercices', label: 'Exercices de musculation', hint: 'Fiches par groupe musculaire' },
  { to: '/outils', label: 'Calculateurs gratuits', hint: 'Métabolisme de base, dépense, masse grasse' },
  { to: '/blog', label: 'Blog', hint: 'Guides musculation et nutrition' },
  { to: '/tarifs', label: 'Tarifs', hint: 'Gratuit et Premium' },
  { to: '/help', label: 'Aide', hint: 'Questions fréquentes et contact' },
] as const
