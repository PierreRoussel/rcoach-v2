import type { ManifestCatalogSessionTemplate } from '@/lib/catalog/session-template-types'

/** Fallback SEO / prerender corpus — aligné sur le seed Nhost (slugs stables). */
export const OFFICIAL_SESSION_TEMPLATES = [
  {
    slug: 'full-body-debutant-30',
    title_fr: 'Full body débutant — 30 min',
    description_fr:
      'Séance courte pour reprendre la musculation : squat, poussée et tirage au poids du corps ou haltères.',
    level: 'debutant',
    duration_minutes: 30,
    goal_tags: ['full_body', 'prise_masse'],
    exercises: [
      { name_fr: 'Squat (haltères)', muscle_group: 'legs' },
      { name_fr: 'Pompes déclinées', muscle_group: 'chest' },
      { name_fr: 'Rowing haltère', muscle_group: 'back' },
    ],
  },
  {
    slug: 'haut-du-corps-intermediaire-40',
    title_fr: 'Haut du corps intermédiaire — 40 min',
    description_fr:
      "Épaules, dos et bras avec des exercices polyarticulaires puis d'isolation.",
    level: 'intermediaire',
    duration_minutes: 40,
    goal_tags: ['prise_masse', 'full_body'],
    exercises: [
      { name_fr: 'Développé militaire haltères', muscle_group: 'shoulders' },
      { name_fr: 'Rowing haltère', muscle_group: 'back' },
      { name_fr: 'Curl biceps', muscle_group: 'biceps' },
      { name_fr: 'Dips triceps', muscle_group: 'triceps' },
    ],
  },
] as const satisfies readonly ManifestCatalogSessionTemplate[]