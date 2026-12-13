import type { AeoHowTo } from '@/content/marketing/aeo'
import {
  PLAY_STORE_URL,
  SITE_DEFAULT_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  absoluteUrl,
} from '@/lib/seo/site'

const SOFTWARE_FEATURE_LIST = [
  'Carnet de musculation (séries, charges, repos)',
  'Journal nutrition et macros (calories, protéines, glucides, lipides)',
  'Scan code-barres Open Food Facts',
  'Objectif de poids et suivi de progression',
  'Planning et modèles de séance',
  'Streaks et médailles',
  'Application Android et web en français',
]

export function softwareApplicationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE_NAME,
    alternateName: ['rCoach', 'R Coach'],
    applicationCategory: 'HealthApplication',
    applicationSubCategory: 'FitnessApplication',
    operatingSystem: 'Web, Android',
    inLanguage: ['fr', 'en'],
    installUrl: PLAY_STORE_URL,
    downloadUrl: PLAY_STORE_URL,
    url: SITE_URL,
    image: absoluteUrl('/logo.png'),
    description: SITE_DEFAULT_DESCRIPTION,
    featureList: SOFTWARE_FEATURE_LIST,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'EUR',
      description:
        'Gratuit pour démarrer (séances, macros, objectif poids). Premium optionnel.',
    },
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

export function howToJsonLd(howto: AeoHowTo) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: howto.name,
    description: howto.description,
    inLanguage: 'fr',
    step: howto.steps.map((step, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      name: step.name,
      text: step.text,
    })),
  }
}

export function blogPostingJsonLd(input: {
  title: string
  description: string
  slug: string
  publishedAt: string
  coverImage?: string
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: input.title,
    description: input.description,
    datePublished: input.publishedAt,
    image: input.coverImage ? absoluteUrl(input.coverImage) : absoluteUrl('/og-share-default.svg'),
    author: {
      '@type': 'Organization',
      name: SITE_NAME,
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      logo: {
        '@type': 'ImageObject',
        url: absoluteUrl('/logo.png'),
      },
    },
    mainEntityOfPage: absoluteUrl(`/blog/${input.slug}`),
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
      '@type': 'SportsActivityLocation',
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
