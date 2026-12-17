#!/usr/bin/env node
/**
 * Seed idempotent d'une paire coach ↔ athlète pour les e2e (audit P0-08).
 *
 * Variables (.env.local ou environnement) :
 *   VITE_NHOST_SUBDOMAIN, VITE_NHOST_REGION, CODEGEN_HASURA_ADMIN_SECRET (ou NHOST_ADMIN_SECRET)
 *   E2E_COACH_EMAIL, E2E_COACH_PASSWORD, E2E_ATHLETE_EMAIL, E2E_ATHLETE_PASSWORD
 *
 * Effets (rejouables) : crée les deux comptes s'ils n'existent pas, vérifie leurs
 * emails, passe le coach en rôle « coach », relie la paire (coach_clients actif) et
 * (re)crée le programme « E2E — Programme coach » avec une séance aujourd'hui.
 * Ne jamais lancer contre la production avec de vrais utilisateurs.
 *
 * Usage : node scripts/seed-e2e-coach.mjs
 * Puis compléter .local/test-account.md (voir e2e/README.md).
 */
import { randomUUID } from 'node:crypto'

import { buildE2eProgram, buildE2eSnapshot, E2E_PROGRAM_NAME, nhostServiceUrl } from './lib/e2e-coach-seed.mjs'
import { describeMissingNhostEnv, loadEnvLocal } from './lib/load-env-local.mjs'

loadEnvLocal()

const missing = describeMissingNhostEnv()
for (const key of ['E2E_COACH_EMAIL', 'E2E_COACH_PASSWORD', 'E2E_ATHLETE_EMAIL', 'E2E_ATHLETE_PASSWORD']) {
  if (!process.env[key]?.trim()) missing.push(key)
}
if (missing.length > 0) {
  console.error(`Variables manquantes : ${missing.join(', ')}`)
  process.exit(1)
}

const subdomain = process.env.NHOST_SUBDOMAIN ?? process.env.VITE_NHOST_SUBDOMAIN
const region = process.env.NHOST_REGION ?? process.env.VITE_NHOST_REGION ?? ''
const adminSecret = process.env.NHOST_ADMIN_SECRET ?? process.env.CODEGEN_HASURA_ADMIN_SECRET
const graphqlUrl = nhostServiceUrl('graphql', subdomain, region)
const authUrl = nhostServiceUrl('auth', subdomain, region)

async function admin(query, variables = {}) {
  const response = await fetch(graphqlUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hasura-admin-secret': adminSecret },
    body: JSON.stringify({ query, variables }),
  })
  const body = await response.json()
  if (body.errors?.length) {
    // Détail Postgres (contrainte, trigger) : visible seulement avec le secret admin.
    const detail = (error) => {
      const internal = error.extensions?.internal?.error
      return internal ? ` ${JSON.stringify(internal)}` : ''
    }
    throw new Error(body.errors.map((error) => `${error.message}${detail(error)}`).join(', '))
  }
  return body.data
}

async function ensureUser(email, password, displayName) {
  const find = async () =>
    (await admin(`query($email: citext!) { users(where: { email: { _eq: $email } }) { id } }`, { email }))
      .users[0]?.id ?? null

  let id = await find()
  if (!id) {
    const response = await fetch(`${authUrl}/signup/email-password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, options: { displayName } }),
    })
    if (!response.ok && response.status !== 409) {
      throw new Error(`Inscription ${email} : HTTP ${response.status} ${await response.text()}`)
    }
    id = await find()
  }
  if (!id) throw new Error(`Utilisateur ${email} introuvable après inscription.`)

  await admin(
    `mutation($id: uuid!) { updateUser(pk_columns: { id: $id }, _set: { emailVerified: true }) { id } }`,
    { id },
  )
  return id
}

async function ensureProfile(id, displayName, role) {
  await admin(
    `mutation($object: profiles_insert_input!) {
      insert_profiles_one(
        object: $object
        on_conflict: { constraint: profiles_pkey, update_columns: [display_name, role] }
      ) { id }
    }`,
    {
      object: {
        id,
        display_name: displayName,
        role,
        onboarding_completed_at: new Date().toISOString(),
        // NOT NULL depuis social ; même format que public.generate_friend_code()
        // (ignoré si le profil existe déjà : absent de update_columns).
        friend_code: `RCOACH-${randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`,
      },
    },
  )
}

/**
 * Coach Premium : le plan gratuit plafonne à 6 modèles (free_template_cap_reached)
 * et les specs coach en créent. Purge aussi les modèles « E2E delete … » laissés
 * par un run interrompu de program-builder.spec.ts.
 */
async function ensureCoachPremium(coachId) {
  await admin(
    `mutation($object: subscriptions_insert_input!) {
      insert_subscriptions_one(
        object: $object
        on_conflict: { constraint: subscriptions_user_id_key, update_columns: [tier, status, current_period_end] }
      ) { id }
    }`,
    // Essai Premium long (premium « active » sans fournisseur : billing_required).
    {
      object: {
        user_id: coachId,
        tier: 'premium',
        status: 'trialing',
        current_period_end: new Date(Date.now() + 365 * 86_400_000).toISOString(),
      },
    },
  )
  await admin(
    `mutation($coachId: uuid!) {
      delete_workout_templates(where: { user_id: { _eq: $coachId }, name: { _like: "E2E delete %" } }) { affected_rows }
    }`,
    { coachId },
  )
}

async function ensureLink(coachId, athleteId, email) {
  const data = await admin(
    `query($coachId: uuid!, $athleteId: uuid!) {
      coach_clients(where: { coach_id: { _eq: $coachId }, athlete_id: { _eq: $athleteId } }) { id }
    }`,
    { coachId, athleteId },
  )
  const existing = data.coach_clients[0]?.id
  if (existing) {
    await admin(
      `mutation($id: uuid!) { update_coach_clients_by_pk(pk_columns: { id: $id }, _set: { status: "active" }) { id } }`,
      { id: existing },
    )
    return existing
  }
  const inserted = await admin(
    `mutation($object: coach_clients_insert_input!) { insert_coach_clients_one(object: $object) { id } }`,
    { object: { coach_id: coachId, athlete_id: athleteId, invited_email: email, status: 'active' } },
  )
  return inserted.insert_coach_clients_one.id
}

async function resetProgram(coachId, athleteId) {
  await admin(
    `mutation($coachId: uuid!, $name: String!) {
      delete_programs(where: { coach_id: { _eq: $coachId }, name: { _eq: $name } }) { affected_rows }
    }`,
    { coachId, name: E2E_PROGRAM_NAME },
  )
  const { exercises } = await admin(
    `query { exercises(where: { is_public: { _eq: true } }, order_by: { name: asc }, limit: 1) { id name muscle_group equipment } }`,
  )
  if (!exercises[0]) throw new Error('Aucun exercice public pour construire la séance.')
  // program_sessions.workout_template_id est NOT NULL : modèle coach réel (rejouable).
  await admin(
    `mutation($coachId: uuid!, $name: String!) {
      delete_workout_templates(where: { user_id: { _eq: $coachId }, name: { _eq: $name } }) { affected_rows }
    }`,
    { coachId, name: E2E_TEMPLATE_NAME },
  )
  const { insert_workout_templates_one: template } = await admin(
    `mutation($object: workout_templates_insert_input!) { insert_workout_templates_one(object: $object) { id } }`,
    {
      object: {
        user_id: coachId,
        name: E2E_TEMPLATE_NAME,
        scope: 'coach',
        default_rest_seconds: 60,
        workout_template_exercises: {
          data: [
            {
              exercise_id: exercises[0].id,
              equipment: exercises[0].equipment ?? 'other',
              sort_order: 0,
              workout_template_sets: {
                data: [0, 1].map((set_index) => ({ set_index, weight_kg: 20, reps: 10, rest_seconds: 60 })),
              },
            },
          ],
        },
      },
    },
  )
  const snapshot = buildE2eSnapshot({
    templateId: template.id,
    exercise: exercises[0],
    capturedAt: new Date().toISOString(),
  })
  await admin(
    `mutation($object: programs_insert_input!) { insert_programs_one(object: $object) { id } }`,
    { object: buildE2eProgram({ coachId, athleteId, today: new Date(), snapshot, templateId: template.id }) },
  )
}

const E2E_TEMPLATE_NAME = 'E2E — Séance du jour'

const coachEmail = process.env.E2E_COACH_EMAIL.trim()
const athleteEmail = process.env.E2E_ATHLETE_EMAIL.trim()

const coachId = await ensureUser(coachEmail, process.env.E2E_COACH_PASSWORD, 'Coach E2E')
const athleteId = await ensureUser(athleteEmail, process.env.E2E_ATHLETE_PASSWORD, 'Athlète E2E')
await ensureProfile(coachId, 'Coach E2E', 'coach')
await ensureProfile(athleteId, 'Athlète E2E', 'athlete')
await ensureCoachPremium(coachId)
await ensureLink(coachId, athleteId, athleteEmail)
await resetProgram(coachId, athleteId)

console.log('Paire e2e prête.')
console.log(`Coach   : ${coachEmail} (${coachId})`)
console.log(`Athlète : ${athleteEmail} (${athleteId})`)
console.log('Ajoutez dans .local/test-account.md :')
console.log('| Email coach | ... |  | Mot de passe coach | ... |')
console.log('| Email athlète coaché | ... |  | Mot de passe athlète coaché | ... |')
