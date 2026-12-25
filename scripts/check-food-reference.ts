/**
 * Vérifie sur le vrai catalogue que chaque aliment du référentiel IA existe et que
 * ses kcal sont à ±5 % de la valeur attendue. Lecture seule.
 * Usage : npm run check:food-reference
 * Accès : CODEGEN_HASURA_ADMIN_SECRET, sinon compte RCOACH_E2E_EMAIL / RCOACH_E2E_PASSWORD.
 * Avec le compte, `catalog_slug` n'est lisible qu'une fois la migration
 * 1766240000000_ai_meal_photo et sa metadata déployées.
 */
import expected from '../src/lib/nutrition/ai-entry/food-reference.expected.json'
import { FOOD_REFERENCES } from '../src/lib/nutrition/ai-entry/food-reference.ts'

const TOLERANCE = 0.05
const subdomain = process.env.VITE_NHOST_SUBDOMAIN ?? 'knnxqdyuwqvdrupkbvgr'
const region = process.env.VITE_NHOST_REGION ?? 'eu-central-1'

type Row = { name: string; calories: number; ciqual_code: string | null; catalog_slug?: string | null }

async function authHeaders(): Promise<Record<string, string>> {
  const secret = process.env.CODEGEN_HASURA_ADMIN_SECRET?.trim()
  if (secret) return { 'x-hasura-admin-secret': secret }
  const response = await fetch(`https://${subdomain}.auth.${region}.nhost.run/v1/signin/email-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: process.env.RCOACH_E2E_EMAIL, password: process.env.RCOACH_E2E_PASSWORD }),
  })
  const payload = (await response.json()) as { session?: { accessToken: string } | null }
  if (!payload.session) throw new Error(`Connexion impossible (${response.status}).`)
  return { Authorization: `Bearer ${payload.session.accessToken}` }
}

async function fetchRows(headers: Record<string, string>, query: string, values: string[]): Promise<Row[]> {
  const response = await fetch(`https://${subdomain}.graphql.${region}.nhost.run/v1`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ query, variables: { values } }),
  })
  const payload = (await response.json()) as { data?: { foods: Row[] }; errors?: { message: string }[] }
  if (!payload.data) throw new Error(payload.errors?.[0]?.message ?? 'Réponse vide.')
  return payload.data.foods
}

const headers = await authHeaders()
const codes = FOOD_REFERENCES.flatMap(({ ciqualCode }) => ciqualCode ?? [])
const slugs = FOOD_REFERENCES.flatMap(({ catalogSlug }) => catalogSlug ?? [])
const problems: string[] = []

const ciqualRows = await fetchRows(
  headers,
  `query CheckCiqual($values: [String!]!) { foods(where: { source: { _eq: ciqual }, ciqual_code: { _in: $values } }) { name calories ciqual_code } }`,
  codes,
)
const slugRows = await fetchRows(
  headers,
  `query CheckSlugs($values: [String!]!) { foods(where: { source: { _eq: rcoach }, catalog_slug: { _in: $values } }) { name calories ciqual_code catalog_slug } }`,
  slugs,
).catch((error: Error) => {
  problems.push(`Aliments rcoach non vérifiables (${slugs.join(', ')}) : ${error.message}`)
  return null
})

let checked = 0
for (const reference of FOOD_REFERENCES) {
  const rows = reference.ciqualCode
    ? ciqualRows.filter((row) => row.ciqual_code === reference.ciqualCode)
    : slugRows?.filter((row) => row.catalog_slug === reference.catalogSlug)
  if (!rows) continue
  checked += 1
  const kcal100 = expected.find(({ key }) => key === reference.key)!.kcal100
  if (rows.length !== 1) problems.push(`${reference.key} : ${rows.length} ligne(s) au lieu de 1`)
  else if (Math.abs(rows[0]!.calories - kcal100) > kcal100 * TOLERANCE) {
    problems.push(`${reference.key} : ${rows[0]!.calories} kcal au lieu de ${kcal100} (${rows[0]!.name})`)
  }
}

console.log(`${checked} aliments vérifiés sur ${FOOD_REFERENCES.length}.`)
for (const problem of problems) console.error(`- ${problem}`)
process.exit(problems.length > 0 ? 1 : 0)
