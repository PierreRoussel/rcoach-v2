import { z } from 'zod'

import { parseMdxMeta } from '@/lib/seo/mdx-content'

/** Public visé par une page d'aide = dossier `src/content/help/<audience>/`. */
export const helpAudienceSchema = z.enum(['coach', 'athlete'])

/**
 * Rubriques des sommaires d'aide (ordre d'affichage = ordre de l'enum). Les
 * rubriques sans page pour un public sont omises de son sommaire.
 */
export const helpSectionSchema = z.enum([
  'demarrer',
  'clients',
  'programmes',
  'suivi',
  'nutrition',
  'entrainement',
  'communaute',
  'appareils',
  'compte',
])

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date attendue au format AAAA-MM-JJ')

export const helpArticleMetaSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(50).max(170),
  updatedAt: isoDateSchema,
  section: helpSectionSchema,
  /** Position dans le sommaire (croissante). */
  order: z.number().int().positive(),
  /** Écrans de l'app décrits par la page : liens « Ouvrir l'écran ». */
  screens: z
    .array(z.object({ label: z.string().min(1), path: z.string().regex(/^\/(app|coach)(\/|$)/) }))
    .default([]),
  /** Étapes principales → JSON-LD HowTo. */
  howTo: z
    .object({
      name: z.string().min(1),
      steps: z.array(z.object({ name: z.string().min(1), text: z.string().min(1) })).min(2),
    })
    .optional(),
  /** Questions fréquentes affichées en fin de page → JSON-LD FAQPage. */
  faq: z
    .array(z.object({ question: z.string().min(1), answer: z.string().min(1) }))
    .default([]),
  /** Slugs d'autres pages de la même rubrique d'aide. */
  relatedSlugs: z.array(z.string().min(1)).default([]),
})

export type HelpAudience = z.infer<typeof helpAudienceSchema>
export type HelpSection = z.infer<typeof helpSectionSchema>
export type HelpArticleMeta = z.infer<typeof helpArticleMetaSchema>

export const HELP_SECTION_LABELS: Record<HelpSection, string> = {
  demarrer: 'Bien démarrer',
  clients: 'Clients et données',
  programmes: 'Programmes et séances',
  suivi: 'Suivi et communication',
  nutrition: 'Nutrition',
  entrainement: 'Entraînement',
  communaute: 'Social et coach',
  appareils: 'Montre, santé et hors ligne',
  compte: 'Compte et données',
}

/**
 * Slugs des pages d'aide coach, dans l'ordre du sommaire. Liste légère (sans
 * charger les MDX) pour les liens « ? » des écrans coach ; un test vérifie
 * qu'elle correspond aux fichiers de `src/content/help/coach/`.
 */
export const COACH_HELP_SLUGS = [
  'demarrer',
  'inviter-clients',
  'partage-donnees',
  'tableau-de-bord',
  'fiche-client',
  'maintien-calorique',
  'facturation-client',
  'modeles-seance',
  'programmes',
  'import-seance',
  'prescriptions',
  'statistiques',
  'messages-athletes',
  'bilans-semaine',
] as const

export type CoachHelpSlug = (typeof COACH_HELP_SLUGS)[number]

export const COACH_HELP_PATH = '/help/coach'

/**
 * Slugs des pages d'aide athlète, dans l'ordre du sommaire ; un test vérifie
 * qu'elle correspond aux fichiers de `src/content/help/athlete/`.
 */
export const ATHLETE_HELP_SLUGS = [
  'demarrer',
  'journal-alimentaire',
  'ajouter-un-aliment',
  'seance-active',
  'historique-records',
  'social-partage',
  'coach-invitation',
  'montre-health-connect',
  'hors-ligne-synchronisation',
  'compte-donnees',
] as const

export type AthleteHelpSlug = (typeof ATHLETE_HELP_SLUGS)[number]

export const ATHLETE_HELP_PATH = '/help/athlete'

export type HelpCrumb = { name: string; path: string }

/** Libellés et chemin du sommaire de chaque centre d'aide. */
export const HELP_AUDIENCES: Record<
  HelpAudience,
  { path: string; crumb: string; contactPrefix: string }
> = {
  coach: { path: COACH_HELP_PATH, crumb: 'Espace coach', contactPrefix: 'Aide coach' },
  athlete: { path: ATHLETE_HELP_PATH, crumb: 'Application', contactPrefix: 'Aide application' },
}

/** Fil d'Ariane commun aux pages d'aide d'un public (sans l'accueil). */
export function helpCrumbs(audience: HelpAudience): HelpCrumb[] {
  return [
    { name: 'Aide', path: '/help' },
    { name: HELP_AUDIENCES[audience].crumb, path: HELP_AUDIENCES[audience].path },
  ]
}

/** Fil d'Ariane commun aux pages d'aide coach (sans l'accueil). */
export const COACH_HELP_CRUMBS: HelpCrumb[] = helpCrumbs('coach')

export function parseHelpArticleMeta(meta: unknown, label: string): HelpArticleMeta {
  return parseMdxMeta(helpArticleMetaSchema, meta, `help meta for "${label}"`)
}

/** `../../content/help/coach/demarrer.mdx` → `coach`. */
export function helpAudienceFromPath(path: string): HelpAudience {
  const folder = /\/help\/([^/]+)\/[^/]+\.mdx$/.exec(path)?.[1]
  const parsed = helpAudienceSchema.safeParse(folder)
  if (!parsed.success) {
    throw new Error(`Invalid help content path: ${path}`)
  }
  return parsed.data
}

export function helpArticlePath(audience: HelpAudience, slug: string): string {
  return `/help/${audience}/${slug}`
}
