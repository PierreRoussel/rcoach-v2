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

/**
 * `PUBLIC_CATALOG_PAGE_SIZE` / `PUBLIC_CATALOG_MAX_PAGES` de
 * src/lib/seo/public-exercise-catalog.ts : la RPC plafonne `p_limit` à 200, on
 * enchaîne les pages tant qu'elles sont pleines (comme l'app).
 */
export const CATALOG_PAGE_SIZE = 200
const CATALOG_MAX_PAGES = 25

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

async function fetchGroupPage(endpoint, muscleGroup, offset) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `
        query ExerciseCatalogPrerender($muscleGroup: String, $limit: Int, $offset: Int) {
          list_public_exercises(
            args: { p_muscle_group: $muscleGroup, p_limit: $limit, p_offset: $offset }
          ) {
            value
          }
        }
      `,
      variables: { muscleGroup, limit: CATALOG_PAGE_SIZE, offset },
    }),
  })
  const payload = await response.json()
  const rows = payload?.data?.list_public_exercises?.value
  if (!Array.isArray(rows)) {
    throw new Error(`list_public_exercises(${muscleGroup}, offset ${offset}) returned no rows`)
  }
  return rows.map((row) => ({
    id: String(row.id),
    name: row.name,
    name_fr: row.nameFr,
    muscle_group: row.muscleGroup,
  }))
}

/**
 * Toutes les lignes d'un groupe : pages successives jusqu'à une page incomplète
 * (même boucle que `collectCatalogPages` côté app).
 */
export async function fetchAllGroupRows(fetchPage, pageSize = CATALOG_PAGE_SIZE, maxPages = CATALOG_MAX_PAGES) {
  const rows = []
  for (let page = 0; page < maxPages; page += 1) {
    const batch = await fetchPage(rows.length)
    rows.push(...batch)
    if (batch.length < pageSize) {
      break
    }
  }
  return rows
}

/**
 * Rejoue `task` jusqu'à `attempts` fois (pause croissante) : une page de la RPC
 * en échec passager ne doit pas retirer tout un groupe du prérendu.
 */
export async function withRetries(task, attempts = 3, delayMs = 1_000) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await task()
    } catch (error) {
      if (attempt >= attempts) {
        throw error
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt))
    }
  }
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
      Object.keys(GROUP_TO_SLUG).map((muscleGroup) =>
        fetchAllGroupRows((offset) => withRetries(() => fetchGroupPage(endpoint, muscleGroup, offset))),
      ),
    )
    for (const groupRows of groups) {
      paths.push(...exerciseDetailPaths(groupRows))
    }
    console.log(
      `Exercise catalog: ${groups.reduce((sum, rows) => sum + rows.length, 0)} public sheets (${Object.keys(
        GROUP_TO_SLUG,
      )
        .map((group, index) => `${group} ${groups[index].length}`)
        .join(', ')})`,
    )
  } catch {
    return ['/exercices', ...EXERCISE_CATALOG_GROUP_PATHS]
  }

  return [...new Set(paths)]
}
