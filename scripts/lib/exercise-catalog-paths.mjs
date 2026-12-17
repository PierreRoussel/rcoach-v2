import { loadEnvLocal } from './load-env-local.mjs'
import { slugifyFr } from './slugify-fr.mjs'

const GROUP_TO_SLUG = {
  chest: 'pectoraux',
  back: 'dos',
  shoulders: 'epaules',
  biceps: 'biceps',
  triceps: 'triceps',
  legs: 'jambes',
  glutes: 'fessiers',
  abs: 'abdos',
  full_body: 'corps-entier',
  cardio: 'cardio',
}

export const EXERCISE_CATALOG_GROUP_PATHS = Object.values(GROUP_TO_SLUG).map(
  (slug) => `/exercices/${slug}`,
)

/** `DEFAULT_LIMIT` de src/lib/seo/public-exercise-catalog.ts (une page par groupe). */
const APP_CATALOG_GROUP_LIMIT = 100

function exerciseSlug(nameFr, name) {
  const base = slugifyFr((nameFr ?? name ?? 'exercice').trim())
  return base || 'exercice'
}

function buildPath(row, slug) {
  const groupSlug = GROUP_TO_SLUG[row.muscle_group] ?? 'corps-entier'
  return `/exercices/${groupSlug}/${slug}`
}

function shortIdSuffix(id) {
  return String(id).replace(/-/g, '').slice(0, 8)
}

/**
 * Chemins des fiches d'un groupe, calculés comme l'app (`fetchPublicExerciseCatalog`) :
 * lignes dans l'ordre renvoyé par la RPC, suffixe d'id si le slug est déjà pris
 * *dans le groupe*.
 */
export function exerciseDetailPaths(groupRows) {
  const used = new Map()
  return groupRows
    .filter((row) => GROUP_TO_SLUG[row.muscle_group])
    .map((row) => {
      const base = exerciseSlug(row.name_fr, row.name)
      const count = used.get(base) ?? 0
      used.set(base, count + 1)
      const slug = count === 0 ? base : `${base}-${shortIdSuffix(row.id)}`
      return buildPath(row, slug)
    })
}

/** Même requête que l'app : RPC publique, une page par groupe musculaire. */
async function fetchGroupRows(endpoint, muscleGroup) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `
        query ExerciseCatalogPrerender($muscleGroup: String, $limit: Int) {
          list_public_exercises(args: { p_muscle_group: $muscleGroup, p_limit: $limit }) {
            value
          }
        }
      `,
      variables: { muscleGroup, limit: APP_CATALOG_GROUP_LIMIT },
    }),
  })
  const payload = await response.json()
  const rows = payload?.data?.list_public_exercises?.value
  if (!Array.isArray(rows)) {
    throw new Error(`list_public_exercises(${muscleGroup}) returned no rows`)
  }
  return rows.map((row) => ({
    id: String(row.id),
    name: row.name,
    name_fr: row.nameFr,
    muscle_group: row.muscleGroup,
  }))
}

export async function fetchExerciseCatalogPrerenderPaths() {
  loadEnvLocal()
  const subdomain = process.env.VITE_NHOST_SUBDOMAIN
  const region = process.env.VITE_NHOST_REGION ?? 'eu-central-1'

  const paths = ['/exercices', ...EXERCISE_CATALOG_GROUP_PATHS]

  if (!subdomain?.trim()) {
    return paths
  }

  const endpoint = `https://${subdomain}.hasura.${region}.nhost.run/v1/graphql`

  try {
    const groups = await Promise.all(
      Object.keys(GROUP_TO_SLUG).map((muscleGroup) => fetchGroupRows(endpoint, muscleGroup)),
    )
    for (const groupRows of groups) {
      paths.push(...exerciseDetailPaths(groupRows))
    }
  } catch {
    return ['/exercices', ...EXERCISE_CATALOG_GROUP_PATHS]
  }

  return [...new Set(paths)]
}
