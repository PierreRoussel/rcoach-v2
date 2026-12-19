import { LEGAL_BASE_URL } from '@/lib/legal/config'

export const SITE_NAME = 'RCoach'
export const SITE_URL = LEGAL_BASE_URL.replace(/\/$/, '')

/** Package Android officiel — listing Play Store vérifié (com.rcoach.app). */
export const ANDROID_PACKAGE_ID = 'com.rcoach.app'

/** URL publique Google Play — ne pas inventer d’autre listing. */
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE_ID}`

export const SITE_DEFAULT_DESCRIPTION =
  'App française gratuite pour noter macros, suivre le poids et logger ses séances. RCoach : musculation + nutrition sur Android et le web.'

/** PNG 1200×630 : les réseaux sociaux n’affichent pas les images de partage SVG. */
export const SITE_DEFAULT_OG_IMAGE = '/og-share-default.png'

/**
 * Dimensions des images de partage connues (image par défaut et couvertures de
 * blog générées en 1200×630) ; `null` pour une image externe (poster d'exercice…).
 */
export function knownOgImageSize(src: string): { width: number; height: number } | null {
  if (src === SITE_DEFAULT_OG_IMAGE || src.startsWith('/blog/covers/')) {
    return { width: 1200, height: 630 }
  }
  return null
}

/**
 * Captures produit (kit Play Store) servies depuis public/marketing, en WebP 540 px
 * (les PNG 1080 px à côté restent la source des couvertures de blog).
 * `src` = Obsidienne (sombre, utilisée aussi pour SEO/OG), `srcLight` = Crème.
 * Régénérer : `node assets/play-store/source/generate.mjs [--light]`.
 */
export const MARKETING_PHONE_SHOTS = [
  {
    src: '/marketing/phone-home.webp',
    srcLight: '/marketing/phone-home-light.webp',
    alt: 'Écran d’accueil RCoach : séances du jour et progression',
  },
  {
    src: '/marketing/phone-stats.webp',
    srcLight: '/marketing/phone-stats-light.webp',
    alt: 'Statistiques RCoach : volume et évolution des charges',
  },
  {
    src: '/marketing/phone-overload.webp',
    srcLight: '/marketing/phone-overload-light.webp',
    alt: 'Suggestion de surcharge progressive pendant une séance',
  },
  {
    src: '/marketing/phone-diet.webp',
    srcLight: '/marketing/phone-diet-light.webp',
    alt: 'Journal nutrition RCoach : calories et macros du jour',
  },
] as const

export type MarketingPhoneShot = (typeof MARKETING_PHONE_SHOTS)[number]

/** Capture assortie au mode clair/sombre actif du site. */
export function marketingPhoneShotSrc(
  shot: MarketingPhoneShot,
  colorMode: 'light' | 'dark',
): string {
  return colorMode === 'dark' ? shot.src : shot.srcLight
}

export const MARKETING_HEADER_NAV = [
  { label: 'Fonctionnalités', to: '/fonctionnalites' as const },
  { label: 'Tarifs', to: '/tarifs' as const },
  { label: 'Blog', to: '/blog' as const },
  { label: 'Roadmap', to: '/roadmap' as const },
  { label: 'FAQ', to: '/' as const, hash: 'faq' as const },
] as const

export const MARKETING_NAV = [
  { label: 'Fonctionnalités', to: '/fonctionnalites' },
  { label: 'Outils', to: '/outils' },
  { label: 'Exercices', to: '/exercices' },
  { label: 'Modèles de séance', to: '/modeles-seance' },
  { label: 'Générateur de séance', to: '/generateur-entrainement' },
  { label: 'Musculation', to: '/application-musculation' },
  { label: 'Nutrition', to: '/application-nutrition' },
  { label: 'Coachs', to: '/pour-les-coachs' },
  { label: 'Tarifs', to: '/tarifs' },
  { label: 'Blog', to: '/blog' },
  { label: 'Roadmap', to: '/roadmap' },
] as const

// Liste des pages publiques prérendues (prérendu, sitemap, _routes.json) :
// source unique dans scripts/lib/public-routes.mjs (`MARKETING_STATIC_PATHS`).

export function absoluteUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${SITE_URL}${normalized}`
}
