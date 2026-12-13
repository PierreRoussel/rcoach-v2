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

export async function fetchExerciseCatalogPrerenderPaths() {
  loadEnvLocal()
  const subdomain = process.env.VITE_NHOST_SUBDOMAIN
  const region = process.env.VITE_NHOST_REGION ?? 'eu-central-1'
  const adminSecret = process.env.CODEGEN_HASURA_ADMIN_SECRET

  const paths = ['/exercices', ...EXERCISE_CATALOG_GROUP_PATHS]

  if (!subdomain?.trim() || !adminSecret?.trim()) {
    return paths
  }

  const endpoint = `https://${subdomain}.hasura.${region}.nhost.run/v1/graphql`
  const query = `
    query ExerciseCatalogPrerender {
      exercises(
        where: {
          is_public: { _eq: true }
          content_status: { _in: ["ready", "partial"] }
        }
        limit: 500
        order_by: { name: asc }
      ) {
        id
        name
        name_fr
        muscle_group
      }
    }
  `

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-hasura-admin-secret': adminSecret,
      },
      body: JSON.stringify({ query }),
    })

    const payload = await response.json()
    const rows = payload?.data?.exercises
    if (!Array.isArray(rows)) {
      return paths
    }

    const used = new Map()
    for (const row of rows) {
      const base = exerciseSlug(row.name_fr, row.name)
      const count = used.get(base) ?? 0
      used.set(base, count + 1)
      const slug = count === 0 ? base : `${base}-${shortIdSuffix(row.id)}`
      paths.push(buildPath(row, slug))
    }
  } catch {
    return paths
  }

  return [...new Set(paths)]
}