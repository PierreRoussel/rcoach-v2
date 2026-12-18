import type { AeoHowTo } from '@/content/marketing/aeo'
import {
  LEGAL_FOUNDED_AT,
  LEGAL_PUBLISHER_ADDRESS,
  SUPPORT_EMAIL,
} from '@/lib/legal/config'
import {
  PREMIUM_ANNUAL_PRICE_CENTS,
  PREMIUM_MONTHLY_PRICE_CENTS,
} from '@/lib/admin/subscription-mrr-cents'
import {
  PLAY_STORE_URL,
  SITE_DEFAULT_DESCRIPTION,
  SITE_DEFAULT_OG_IMAGE,
  SITE_NAME,
  SITE_URL,
  absoluteUrl,
} from '@/lib/seo/site'
import type { MuscleGroup } from '@/lib/workout/exercise-meta'

const FRENCH_MONTHS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]

/** « 27 juillet 2022 » → « 2022-07-27 » (null si le format change). */
export function frenchDateToIso(value: string): string | null {
  const match = /^(\d{1,2})\s+(\S+)\s+(\d{4})$/.exec(value.trim())
  const month = match ? FRENCH_MONTHS.indexOf(match[2]!.toLowerCase()) + 1 : 0
  if (!match || month === 0) {
    return null
  }
  return `${match[3]}-${String(month).padStart(2, '0')}-${match[1]!.padStart(2, '0')}`
}

const LEGAL_FOUNDED_AT_ISO = frenchDateToIso(LEGAL_FOUNDED_AT)

const SOFTWARE_FEATURE_LIST = [
  'Carnet de musculation (séries, charges, repos)',
  'Journal nutrition et macros (calories, protéines, glucides, lipides)',
  'Scan code-barres Open Food Facts',
  'Objectif de poids et suivi de progression',
  'Planning et modèles de séance',
  'Streaks et médailles',
  'Application Android et web en français',
]

/** Prix Premium : même source que la page Tarifs (`subscription-mrr-cents`). */
function premiumOffer(name: string, priceCents: number, billingDuration: 'P1M' | 'P1Y') {
  const price = (priceCents / 100).toFixed(2)
  return {
    '@type': 'Offer',
    name,
    price,
    priceCurrency: 'EUR',
    category: 'subscription',
    priceSpecification: {
      '@type': 'UnitPriceSpecification',
      price,
      priceCurrency: 'EUR',
      billingDuration,
    },
  }
}

export function softwareApplicationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE_NAME,
    alternateName: ['rCoach', 'R Coach'],
    applicationCategory: 'HealthApplication',
    applicationSubCategory: 'FitnessApplication',
    operatingSystem: 'Web, Android, Wear OS',
    // Interface uniquement en français (pas d'i18n).
    inLanguage: 'fr',
    installUrl: PLAY_STORE_URL,
    downloadUrl: PLAY_STORE_URL,
    url: SITE_URL,
    image: absoluteUrl('/logo.png'),
    description: SITE_DEFAULT_DESCRIPTION,
    featureList: SOFTWARE_FEATURE_LIST,
    offers: [
      {
        '@type': 'Offer',
        name: 'Gratuit',
        price: '0',
        priceCurrency: 'EUR',
        description:
          'Gratuit pour démarrer (séances, macros, objectif poids). Premium optionnel.',
      },
      premiumOffer('Premium mensuel', PREMIUM_MONTHLY_PRICE_CENTS, 'P1M'),
      premiumOffer('Premium annuel', PREMIUM_ANNUAL_PRICE_CENTS, 'P1Y'),
    ],
    sameAs: [PLAY_STORE_URL],
  }
}

export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_URL,
    logo: absoluteUrl('/logo.png'),
    sameAs: [PLAY_STORE_URL],
    description: SITE_DEFAULT_DESCRIPTION,
  }
}

/**
 * Page « À propos » : AboutPage dont l'entité principale est l'organisation,
 * avec les informations légales publiques (adresse, contact, création).
 */
export function aboutPageJsonLd(input: { description: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    url: absoluteUrl('/about'),
    name: `À propos de ${SITE_NAME}`,
    description: input.description,
    inLanguage: 'fr',
    mainEntity: {
      ...organizationJsonLd(),
      '@context': undefined,
      ...(LEGAL_FOUNDED_AT_ISO ? { foundingDate: LEGAL_FOUNDED_AT_ISO } : {}),
      address: {
        '@type': 'PostalAddress',
        streetAddress: LEGAL_PUBLISHER_ADDRESS,
        addressCountry: 'FR',
      },
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: SUPPORT_EMAIL,
        availableLanguage: 'fr',
      },
    },
  }
}

/**
 * Calculateur en ligne gratuit (page `/outils/*`) : application web utilisable
 * sans compte, dans le navigateur.
 */
export function calculatorWebApplicationJsonLd(input: {
  name: string
  description: string
  path: string
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    applicationCategory: 'HealthApplication',
    operatingSystem: 'Web',
    browserRequirements: 'Nécessite JavaScript',
    inLanguage: 'fr',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
  }
}

export function faqPageJsonLd(items: Array<{ question: string; answer: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  }
}

/**
 * HowTo : étapes ; en option l'URL de la page, le matériel (`tool`) et des
 * repères (`HowToTip`, placés après les étapes).
 */
export function howToJsonLd(
  howto: AeoHowTo,
  extra: { path?: string; tools?: string[]; tips?: string[]; image?: string } = {},
) {
  const tips = extra.tips ?? []
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: howto.name,
    description: howto.description,
    inLanguage: 'fr',
    ...(extra.path ? { url: absoluteUrl(extra.path) } : {}),
    ...(extra.image ? { image: extra.image } : {}),
    ...(extra.tools && extra.tools.length > 0
      ? { tool: extra.tools.map((name) => ({ '@type': 'HowToTool', name })) }
      : {}),
    step: [
      ...howto.steps.map((step, index) => ({
        '@type': 'HowToStep',
        position: index + 1,
        name: step.name,
        text: step.text,
      })),
      ...tips.map((text) => ({ '@type': 'HowToTip', text })),
    ],
  }
}

export function blogPostingJsonLd(input: {
  title: string
  description: string
  slug: string
  publishedAt: string
  updatedAt?: string
  coverImage?: string
  tags?: string[]
}) {
  const url = absoluteUrl(`/blog/${input.slug}`)
  // Couverture WebP + image matricielle PNG par défaut (jamais le SVG, refusé par Google).
  const images = [
    ...(input.coverImage ? [absoluteUrl(input.coverImage)] : []),
    absoluteUrl(SITE_DEFAULT_OG_IMAGE),
  ]
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: input.title,
    description: input.description,
    url,
    datePublished: input.publishedAt,
    dateModified: input.updatedAt ?? input.publishedAt,
    inLanguage: 'fr',
    ...(input.tags && input.tags.length > 0 ? { keywords: input.tags.join(', ') } : {}),
    image: images,
    author: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: absoluteUrl('/about'),
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      logo: {
        '@type': 'ImageObject',
        url: absoluteUrl('/logo.png'),
      },
    },
    mainEntityOfPage: url,
  }
}

export function blogIndexItemListJsonLd(
  posts: Array<{ slug: string; title: string; coverImage?: string }>,
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: posts.map((post, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: absoluteUrl(`/blog/${post.slug}`),
      name: post.title,
      ...(post.coverImage ? { image: absoluteUrl(post.coverImage) } : {}),
    })),
  }
}

export function itemListJsonLd(input: {
  name: string
  description: string
  path: string
  items: Array<{ name: string; path: string }>
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    itemListElement: input.items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: absoluteUrl(item.path),
    })),
  }
}

/**
 * Fiche exercice du catalogue. `exerciseType` est le type d'activité
 * (musculation ou cardio), pas le muscle : le groupe musculaire va dans
 * `associatedAnatomy` (sauf « corps entier » et cardio, qui n'en sont pas un).
 * Le matériel n'est pas une propriété d'ExercisePlan : il figure dans le HowTo.
 */
export function exercisePlanJsonLd(input: {
  name: string
  description: string
  path: string
  muscleGroup: MuscleGroup
  muscleLabel: string
  image?: string
}) {
  const isCardio = input.muscleGroup === 'cardio'
  const hasAnatomy = !isCardio && input.muscleGroup !== 'full_body'
  return {
    '@context': 'https://schema.org',
    '@type': 'ExercisePlan',
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    inLanguage: 'fr',
    exerciseType: isCardio ? 'Cardio' : 'Musculation',
    ...(hasAnatomy
      ? { associatedAnatomy: { '@type': 'AnatomicalStructure', name: input.muscleLabel } }
      : {}),
    ...(input.image ? { image: input.image } : {}),
  }
}

export function catalogExercisePlanJsonLd(input: {
  title: string
  description: string
  slug: string
  durationMinutes: number | null
  exercises: string[]
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ExercisePlan',
    name: input.title,
    description: input.description,
    url: absoluteUrl(`/modeles-seance/${input.slug}`),
    inLanguage: 'fr',
    ...(input.durationMinutes
      ? {
          timeRequired: `PT${input.durationMinutes}M`,
        }
      : {}),
    activityDuration: input.durationMinutes
      ? `PT${input.durationMinutes}M`
      : undefined,
    category: 'Musculation',
    exerciseCourse: input.exercises.map((name) => ({
      '@type': 'ExerciseAction',
      name,
      exerciseType: 'StrengthTraining',
    })),
    provider: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: SITE_URL,
    },
  }
}

export function breadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  }
}
