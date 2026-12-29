/**
 * Règles SQL des cours collectifs, sur un vrai Postgres : concurrence, promotion, droits,
 * historique, migration descendante puis montante.
 *
 *   REPLAY_KEEP=1 REPLAY_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres node scripts/replay-migrations.mjs
 *   GROUP_CLASSES_DATABASE_URL=postgres://postgres@127.0.0.1:5432/rcoach_replay node scripts/test-group-classes-sql.mjs
 *
 * N'accepte qu'un serveur local : les tests écrivent et suppriment des comptes.
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const url = process.env.GROUP_CLASSES_DATABASE_URL
if (!url || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) {
  console.error('✗ GROUP_CLASSES_DATABASE_URL doit viser un Postgres local et jetable.')
  process.exit(1)
}

const MIGRATIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../nhost/migrations/default')
const pool = new pg.Pool({ connectionString: url, max: 60 })
const HOUR = 3_600_000

const sql = async (text, params) => (await pool.query(text, params)).rows ?? []
const one = async (text, params) => (await sql(text, params))[0]

/** Appelle une fonction comme Hasura : dans une transaction qui porte la session de la personne. */
async function call(user, name, args = {}) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(`SELECT set_config('hasura.user', $1, true)`, [
      user ? JSON.stringify({ 'x-hasura-role': 'user', 'x-hasura-user-id': user }) : '',
    ])
    const keys = Object.keys(args)
    const list = keys.map((key, index) => `${key} => $${index + 1}`).join(', ')
    const { rows } = await client.query(
      `SELECT (public.${name}(${list})).value AS value`,
      keys.map((key) => (args[key] !== null && typeof args[key] === 'object' ? JSON.stringify(args[key]) : args[key])),
    )
    await client.query('COMMIT')
    return rows[0].value
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

async function person(name, role = 'athlete') {
  const id = randomUUID()
  await sql('INSERT INTO auth.users (id, email, display_name) VALUES ($1, $2, $3)', [id, `${id}@example.com`, name])
  await sql(
    `INSERT INTO public.profiles (id, friend_code, display_name, email) VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name`,
    [id, id.slice(0, 8).toUpperCase(), name, `${id}@example.com`],
  )
  // Sans les triggers : le rôle admin n'est attribuable que par migration.
  if (role !== 'athlete') {
    await sql(`BEGIN; SET LOCAL session_replication_role = replica;
      UPDATE public.profiles SET role = '${role}' WHERE id = '${id}'; COMMIT;`)
  }
  return id
}

const dateIn = (days) => new Date(Date.now() + days * 24 * HOUR).toISOString().slice(0, 10)

async function publish(coach, overrides = {}) {
  const result = await call(coach, 'publish_group_class', {
    p_input: {
      title: 'Cardio chorégraphié',
      dates: [dateIn(10)],
      local_time: '19:00',
      duration_minutes: 60,
      time_zone: 'Europe/Paris',
      capacity: 2,
      venue: 'Studio Rivage',
      ...overrides,
    },
  })
  assert.equal(result.error, undefined, JSON.stringify(result))
  const sessions = await sql('SELECT * FROM group_class_sessions WHERE class_id = $1 ORDER BY starts_at', [
    result.class_id,
  ])
  return { ...result, sessions, id: sessions[0].id }
}

const book = (user, course, ids = [course.id], optOut = false) =>
  call(user, 'book_group_class', { p_token: course.share_token, p_session_ids: ids, p_history_opt_out: optOut })
const statusOf = async (user, session) =>
  one('SELECT * FROM group_class_bookings WHERE user_id = $1 AND session_id = $2', [user, session])
const mails = (user, kind) =>
  sql('SELECT * FROM group_class_notifications WHERE user_id = $1 AND kind = $2', [user, kind])
/** Déplace la séance : `hours` entre maintenant et le début (négatif : déjà commencée). */
const moveTo = (session, hours) =>
  sql(
    `UPDATE group_class_sessions SET starts_at = date_trunc('second', now()) + $2 * interval '1 hour',
     ends_at = date_trunc('second', now()) + ($2 + 1) * interval '1 hour' WHERE id = $1`,
    [session, hours],
  )
const linked = (user, session) =>
  sql('SELECT * FROM workouts WHERE user_id = $1 AND group_class_session_id = $2', [user, session])
const markAll = async (coach, session, attendance, user) =>
  call(coach, 'set_group_class_attendance', {
    p_session_id: session,
    p_booking_ids: [(await statusOf(user, session)).id],
    p_attendance: attendance,
  })
/** Séance envoyée par l'app (Hasura, rôle user). */
const insertWorkout = async (user, values) => {
  const keys = ['user_id', ...Object.keys(values)]
  return one(
    `INSERT INTO workouts (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    [user, ...Object.values(values)],
  )
}

let coach

before(async () => {
  await sql('UPDATE group_class_settings SET open_to_all = true')
  coach = await person('Léa', 'coach')
})
after(() => pool.end())

test('migration descendante puis montante', async () => {
  const names = ['1766330000000_group_classes', '1766330100000_group_class_history', '1766340000000_group_class_payments', '1766350000000_group_class_live']
  const run = (name, file) => pool.query(`BEGIN;${readFileSync(path.join(MIGRATIONS, name, file), 'utf8')};COMMIT;`)
  for (const name of names.toReversed()) await run(name, 'down.sql')
  const left = await sql(
    `SELECT proname FROM pg_proc WHERE proname LIKE 'gc\\_%' OR proname LIKE '%group\\_class%'
     UNION ALL SELECT relname FROM pg_class WHERE relname LIKE 'group\\_class%'`,
  )
  assert.deepEqual(left, [])
  for (const name of names) await run(name, 'up.sql')
  await sql('UPDATE group_class_settings SET open_to_all = true')
})

test('publier : réservé aux coachs ouverts, dates et champs contrôlés', async () => {
  const athlete = await person('Karim')
  const input = { title: 'Yoga', dates: [dateIn(3)], local_time: '19:00', duration_minutes: 60, capacity: 5 }
  const attempt = (user, extra = {}) => call(user, 'publish_group_class', { p_input: { ...input, ...extra } })
  assert.equal((await attempt(athlete)).error, 'not_available')
  assert.equal((await attempt(coach, { title: '  ' })).error, 'title_required')
  assert.equal((await attempt(coach, { dates: [dateIn(-1)] })).error, 'date_in_past')
  assert.equal((await attempt(coach, { dates: ['demain'] })).error, 'invalid_input')
  assert.equal((await attempt(coach, { dates: [] })).error, 'invalid_dates')
  assert.equal((await attempt(coach, { capacity: 201 })).error, 'invalid_capacity')
  assert.equal((await attempt(coach, { online_url: 'http://visio.example' })).error, 'invalid_url')
  assert.equal((await attempt(coach, { time_zone: 'Mars/Olympus' })).error, 'invalid_time_zone')
  assert.equal((await attempt(coach, { access: 'tous' })).error, 'invalid_input')
  assert.equal((await attempt(coach, { dates: Array.from({ length: 27 }, (_, i) => dateIn(i + 1)) })).error, 'too_many_dates')

  await sql('UPDATE group_class_settings SET open_to_all = false')
  assert.equal((await attempt(coach)).error, 'not_available')
  const admin = await person('Admin', 'admin')
  const { email } = await one('SELECT email FROM profiles WHERE id = $1', [coach])
  assert.equal((await call(coach, 'admin_group_class_access', { p_open_to_all: true })).error, 'forbidden')
  assert.equal((await call(admin, 'admin_group_class_access', { p_email: email })).pilots.length, 1)
  assert.ok((await attempt(coach)).class_id)
  assert.equal((await call(admin, 'admin_group_class_access', { p_open_to_all: true })).open_to_all, true)
})

test('un cours à 19 h reste à 19 h au changement d’heure', async () => {
  // Les deux derniers dimanches de mars et d'octobre à venir encadrent forcément un changement.
  const dates = Array.from({ length: 26 }, (_, week) => dateIn(7 * (week + 1)))
  const course = await publish(await person('Nina', 'coach'), { dates })
  const rows = await sql(
    `SELECT DISTINCT (starts_at AT TIME ZONE 'Europe/Paris')::time::text AS local FROM group_class_sessions WHERE class_id = $1`,
    [course.class_id],
  )
  assert.deepEqual(rows, [{ local: '19:00:00' }])
  const offsets = await sql(
    `SELECT DISTINCT (starts_at AT TIME ZONE 'UTC')::time::text AS utc FROM group_class_sessions WHERE class_id = $1`,
    [course.class_id],
  )
  assert.equal(offsets.length, 2)
})

test('50 demandes simultanées sur 1 place : 1 confirmée, 49 en attente, rangs uniques', async () => {
  const course = await publish(coach, { capacity: 1 })
  const people = await Promise.all(Array.from({ length: 50 }, (_, i) => person(`P${i}`)))
  const results = (await Promise.all(people.map((user) => book(user, course)))).map((r) => r.results[0])
  assert.equal(results.filter((r) => r.status === 'confirmed').length, 1)
  const positions = results.filter((r) => r.status === 'waitlisted').map((r) => r.position)
  assert.equal(positions.length, 49)
  assert.deepEqual(positions.sort((a, b) => a - b), Array.from({ length: 49 }, (_, i) => i + 1))

  // 20 annulations simultanées : la place n'est jamais donnée deux fois.
  await Promise.all(people.slice(0, 20).map((user) => call(user, 'cancel_group_class_booking', { p_session_id: course.id })))
  const { count } = await one(
    `SELECT count(*)::int FROM group_class_bookings WHERE session_id = $1 AND status = 'confirmed'`, [course.id])
  assert.equal(count, 1)
})

test('rejouer une réservation : ni doublon, ni second email', async () => {
  const course = await publish(coach)
  const karim = await person('Karim')
  await book(karim, course)
  const again = await book(karim, course)
  assert.equal(again.results[0].status, 'confirmed')
  assert.equal((await mails(karim, 'booked')).length, 1)
})

test('plusieurs dates réservées : un seul email', async () => {
  const course = await publish(coach, { dates: [dateIn(5), dateIn(12), dateIn(19)] })
  const ines = await person('Inès')
  await book(ines, course, course.sessions.map((s) => s.id))
  const sent = await mails(ines, 'booked')
  assert.equal(sent.length, 1)
  assert.equal(sent[0].payload.items.length, 3)
})

test('annuler à temps promeut le premier et lui écrit une fois', async () => {
  const course = await publish(coach, { capacity: 1 })
  const [karim, ines, hugo] = [await person('Karim'), await person('Inès'), await person('Hugo')]
  await book(karim, course)
  await book(ines, course)
  await book(hugo, course)
  assert.deepEqual(await call(karim, 'cancel_group_class_booking', { p_session_id: course.id }), { late: false })
  await call(karim, 'cancel_group_class_booking', { p_session_id: course.id })
  assert.equal((await statusOf(ines, course.id)).status, 'confirmed')
  assert.equal((await statusOf(hugo, course.id)).status, 'waitlisted')
  assert.equal((await mails(ines, 'promoted')).length, 1)
  // Revenir : la même ligne, en fin de file.
  assert.deepEqual((await book(karim, course)).results[0].position, 2)
})

test('annulation tardive, délai juste pour les promus, horaire modifié', async () => {
  const course = await publish(coach, { capacity: 1 })
  const [a, b] = [await person('A'), await person('B')]
  await book(a, course)
  await book(b, course)
  await moveTo(course.id, 5)
  assert.deepEqual(await call(a, 'cancel_group_class_booking', { p_session_id: course.id }), { late: true })
  assert.equal((await statusOf(b, course.id)).status, 'confirmed')
  assert.deepEqual(await call(b, 'cancel_group_class_booking', { p_session_id: course.id }), { late: false })

  await book(a, course)
  const moved = await call(coach, 'update_group_class_sessions', {
    p_session_id: course.id, p_scope: 'one', p_changes: { venue: 'Autre salle' },
  })
  assert.equal(moved.people, 1)
  assert.deepEqual(await call(a, 'cancel_group_class_booking', { p_session_id: course.id }), { late: false })
})

test('à moins de 2 h : plus de promotion, premier arrivé premier servi', async () => {
  const course = await publish(coach, { capacity: 1 })
  const [a, b, c] = [await person('A'), await person('B'), await person('C')]
  await book(a, course)
  await book(b, course)
  await moveTo(course.id, 1.5)
  await call(a, 'cancel_group_class_booking', { p_session_id: course.id })
  assert.equal((await statusOf(b, course.id)).status, 'waitlisted')
  assert.equal((await book(b, course)).results[0].status, 'confirmed')
  assert.equal((await book(c, course)).results[0].status, 'waitlisted')
  await moveTo(course.id, -0.1)
  assert.equal((await book(a, course)).results[0].status, 'session_started')
  assert.equal((await call(b, 'cancel_group_class_booking', { p_session_id: course.id })).error, 'session_started')
  await call(null, 'process_group_class_jobs')
  assert.equal((await statusOf(c, course.id)).status, 'expired')
})

test('modifier une série : tout ou rien, dates en cause nommées, un email par personne', async () => {
  const course = await publish(coach, { dates: [dateIn(5), dateIn(12), dateIn(19)], capacity: 3 })
  const [first, second, third] = course.sessions
  const people = [await person('A'), await person('B')]
  for (const user of people) await book(user, course, [second.id, third.id])
  const refused = await call(coach, 'update_group_class_sessions', {
    p_session_id: first.id, p_scope: 'following', p_changes: { capacity: 1, local_time: '20:00' },
  })
  assert.equal(refused.error, 'capacity_too_low')
  assert.deepEqual(refused.sessions.map((s) => s.session_id), [second.id, third.id])
  assert.deepEqual(
    (await one('SELECT starts_at, capacity FROM group_class_sessions WHERE id = $1', [first.id])),
    { starts_at: first.starts_at, capacity: 3 },
  )

  const done = await call(coach, 'update_group_class_sessions', {
    p_session_id: second.id, p_scope: 'following', p_changes: { local_time: '19:30' },
  })
  assert.deepEqual({ sessions: done.sessions, people: done.people }, { sessions: 2, people: 2 })
  const sent = await mails(people[0], 'changed')
  assert.equal(sent.length, 1)
  assert.equal(sent[0].payload.items.length, 2)
  assert.equal(new Date(sent[0].payload.items[0].previous_starts_at).getTime(), second.starts_at.getTime())
  assert.deepEqual((await one('SELECT starts_at FROM group_class_sessions WHERE id = $1', [first.id])).starts_at, first.starts_at)
})

test('augmenter les places fait monter la file', async () => {
  const course = await publish(coach, { capacity: 1 })
  const people = [await person('A'), await person('B'), await person('C')]
  for (const user of people) await book(user, course)
  const result = await call(coach, 'update_group_class_sessions', {
    p_session_id: course.id, p_scope: 'one', p_changes: { capacity: 2 },
  })
  assert.equal(result.promoted, 1)
  assert.equal((await statusOf(people[1], course.id)).status, 'confirmed')
  assert.equal((await mails(people[1], 'changed')).length, 0)
})

test('annuler une séance prévient confirmés et en attente', async () => {
  const course = await publish(coach, { capacity: 1 })
  const people = [await person('A'), await person('B')]
  for (const user of people) await book(user, course)
  const result = await call(coach, 'update_group_class_sessions', {
    p_session_id: course.id, p_scope: 'one', p_changes: { reason: 'Studio en travaux' }, p_cancel: true,
  })
  assert.equal(result.people, 2)
  for (const user of people) {
    assert.equal((await statusOf(user, course.id)).status, 'cancelled_by_coach')
    assert.equal((await mails(user, 'cancelled'))[0].payload.items[0].cancel_reason, 'Studio en travaux')
  }
  assert.equal((await book(people[0], course)).results[0].status, 'session_cancelled')
})

test('retirer un participant libère sa place et bloque son retour, même par QR', async () => {
  const course = await publish(coach, { capacity: 1 })
  const [a, b] = [await person('A'), await person('B')]
  await book(a, course)
  await book(b, course)
  const booking = await statusOf(a, course.id)
  assert.equal((await call(b, 'remove_group_class_participant', { p_booking_id: booking.id })).error, 'not_found')
  await call(coach, 'remove_group_class_participant', { p_booking_id: booking.id })
  assert.equal((await statusOf(b, course.id)).status, 'confirmed')
  assert.equal((await book(a, course)).results[0].status, 'removed')
  await moveTo(course.id, 0.2)
  const { check_in_token: token } = await one('SELECT check_in_token FROM group_class_sessions WHERE id = $1', [course.id])
  assert.equal((await call(a, 'check_in_with_qr', { p_token: token })).error, 'refused')
})

test('droits : lien, clients, propriétaire, visio', async () => {
  const course = await publish(coach, { access: 'clients', online_url: 'https://visio.example/salle' })
  const [client, stranger] = [await person('Cliente'), await person('Inconnu')]
  await sql(
    `INSERT INTO coach_clients (coach_id, athlete_id, status) VALUES ($1, $2, 'active')`, [coach, client])
  assert.equal((await book(stranger, course)).error, 'clients_only')
  assert.equal((await book(coach, course)).error, 'own_class')
  assert.equal((await book(client, course)).results[0].status, 'confirmed')

  const seen = await call(null, 'get_public_group_class', { p_token: course.share_token })
  assert.deepEqual(Object.keys(seen).sort(), ['coach_name', 'restricted', 'title'])
  const open = await publish(coach, { online_url: 'https://visio.example/salle' })
  await book(client, open)
  const page = JSON.stringify(await call(stranger, 'get_public_group_class', { p_token: open.share_token }))
  for (const secret of ['visio.example', coach, client, 'Cliente', '@example.com', 'check_in']) {
    assert.ok(!page.includes(secret), `la page publique révèle ${secret}`)
  }
  assert.equal((await call(stranger, 'list_group_class_attendees', { p_session_id: open.id })).error, 'not_found')
  assert.equal((await call(stranger, 'get_group_class', { p_class_id: open.class_id })).error, 'not_found')
  assert.ok(!JSON.stringify(await call(coach, 'list_group_class_attendees', { p_session_id: open.id })).includes(client))

  const mine = await call(client, 'get_my_group_class_bookings')
  assert.equal(mine.bookings.find((b) => b.id === open.id).online_url, 'https://visio.example/salle')
  // Le lien d'abord caché aux personnes en attente.
  const full = await publish(coach, { capacity: 1, online_url: 'https://visio.example/salle' })
  await book(client, full)
  await book(stranger, full)
  assert.equal((await call(stranger, 'get_my_group_class_bookings')).bookings[0].online_url, null)
  // Relation terminée : la réservation reste, aucune nouvelle.
  await sql(`UPDATE coach_clients SET status = 'archived' WHERE coach_id = $1 AND athlete_id = $2`, [coach, client])
  assert.equal((await statusOf(client, course.id)).status, 'confirmed')
  assert.equal((await book(client, course)).error, 'clients_only')
})

test('lien renouvelé, cours archivé puis rouvert', async () => {
  const course = await publish(coach)
  const user = await person('A')
  const { share_token: next } = await call(coach, 'rotate_group_class_link', { p_class_id: course.class_id })
  assert.equal((await book(user, course)).error, 'invalid_link')
  await book(user, { ...course, share_token: next })
  await call(coach, 'update_group_class', { p_class_id: course.class_id, p_changes: { archived: true } })
  assert.equal((await call(null, 'get_public_group_class', { p_token: next })).error, 'invalid_link')
  assert.equal((await statusOf(user, course.id)).status, 'confirmed')
  const { share_token: reopened } = await call(coach, 'update_group_class', {
    p_class_id: course.class_id, p_changes: { archived: false },
  })
  assert.notEqual(reopened, next)
  assert.equal((await call(null, 'get_public_group_class', { p_token: reopened })).title, 'Cardio chorégraphié')
})

test('prolonger garde heure et réglages, sans doubler une date', async () => {
  const course = await publish(coach, { capacity: 7 })
  const extend = () => call(coach, 'extend_group_class', { p_class_id: course.class_id, p_dates: [dateIn(17), dateIn(24)] })
  assert.equal((await extend()).added, 2)
  assert.equal((await extend()).error, 'date_exists')
  const rows = await sql('SELECT DISTINCT capacity, series_id FROM group_class_sessions WHERE class_id = $1', [course.class_id])
  assert.equal(rows.length, 1)
})

test('appel : fenêtre, historique créé seulement à la fin, correction', async () => {
  const course = await publish(coach)
  const user = await person('A')
  await book(user, course)
  assert.equal((await markAll(coach, course.id, 'present', user)).error, 'not_open_yet')
  await moveTo(course.id, 0.4)
  assert.deepEqual(await markAll(coach, course.id, 'present', user), { ok: true })
  assert.equal((await linked(user, course.id)).length, 0)

  await moveTo(course.id, -1.1)
  await call(null, 'process_group_class_jobs')
  await call(null, 'process_group_class_jobs')
  const [workout] = await linked(user, course.id)
  const session = await one('SELECT * FROM group_class_sessions WHERE id = $1', [course.id])
  assert.equal((await linked(user, course.id)).length, 1)
  assert.equal(workout.title, 'Cardio chorégraphié')
  assert.deepEqual([workout.started_at, workout.ended_at], [session.starts_at, session.ends_at])

  await markAll(coach, course.id, 'absent', user)
  assert.equal((await one('SELECT count(*)::int FROM workouts WHERE user_id = $1', [user])).count, 0)
  await markAll(coach, course.id, 'present', user)
  assert.equal((await linked(user, course.id)).length, 1)

  await moveTo(course.id, -50)
  assert.equal((await markAll(coach, course.id, 'absent', user)).error, 'closed')
})

test('absent après enrichissement : la séance est détachée, pas effacée', async () => {
  const course = await publish(coach)
  const user = await person('A')
  await book(user, course)
  await moveTo(course.id, -2)
  await markAll(coach, course.id, 'present', user)
  const [workout] = await linked(user, course.id)
  await sql('INSERT INTO workout_feedback (workout_id, user_id, perceived_effort) VALUES ($1, $2, 7)', [workout.id, user])
  await markAll(coach, course.id, 'absent', user)
  const kept = await one('SELECT group_class_session_id, source FROM workouts WHERE id = $1', [workout.id])
  assert.deepEqual(kept, { group_class_session_id: null, source: null })
})

test('séance suivie et séance automatique : une seule ligne, quel que soit l’ordre', async () => {
  for (const order of ['auto-first', 'tracked-first']) {
    for (const explicit of [true, false]) {
      const course = await publish(coach)
      const user = await person('A')
      await book(user, course)
      await moveTo(course.id, -2)
      const session = await one('SELECT * FROM group_class_sessions WHERE id = $1', [course.id])
      const send = () => insertWorkout(user, {
        title: 'Suivie', started_at: session.starts_at, ended_at: session.ends_at,
        ...(explicit ? { group_class_session_id: course.id } : {}),
      })
      if (order === 'auto-first') {
        await markAll(coach, course.id, 'present', user)
        const [auto] = await linked(user, course.id)
        await sql(`INSERT INTO workout_heart_rate (workout_id, avg_bpm, max_bpm) VALUES ($1, 148, 176)`, [auto.id])
        await send()
      } else {
        await send()
        await markAll(coach, course.id, 'present', user)
      }
      const rows = await sql('SELECT * FROM workouts WHERE user_id = $1', [user])
      assert.equal(rows.length, 1, `${order} ${explicit}`)
      assert.equal(rows[0].title, 'Suivie')
      assert.equal(rows[0].group_class_session_id, course.id)
      if (order === 'auto-first') {
        assert.equal((await one('SELECT avg_bpm FROM workout_heart_rate WHERE workout_id = $1', [rows[0].id])).avg_bpm, 148)
      }
      // Passer à absent conserve une séance saisie.
      await markAll(coach, course.id, 'absent', user)
      assert.equal((await sql('SELECT * FROM workouts WHERE user_id = $1', [user])).length, 1)
    }
  }
})

test('le lien vers un cours ne fait jamais refuser une séance', async () => {
  const course = await publish(coach)
  const user = await person('A')
  const times = { started_at: new Date(Date.now() - HOUR), ended_at: new Date() }
  for (const id of [randomUUID(), course.id]) {
    const row = await insertWorkout(user, { title: 'Libre', ...times, group_class_session_id: id })
    assert.equal(row.group_class_session_id, null)
  }
  // Retirée entre-temps, séance suivie hors ligne.
  await book(user, course)
  await call(coach, 'remove_group_class_participant', { p_booking_id: (await statusOf(user, course.id)).id })
  assert.equal((await insertWorkout(user, { title: 'Libre', ...times, group_class_session_id: course.id })).group_class_session_id, null)
  // Déjà une séance suivie rattachée : la seconde reste libre.
  const other = await publish(coach)
  await book(user, other)
  await insertWorkout(user, { title: 'Un', ...times, group_class_session_id: other.id })
  assert.equal((await insertWorkout(user, { title: 'Deux', ...times, group_class_session_id: other.id })).group_class_session_id, null)
  // L'app ne peut pas se faire passer pour l'appel.
  assert.equal((await insertWorkout(user, { title: 'X', ...times, source: 'group_class_replaced' })).source, null)
})

test('séance automatique supprimée, détachée ou refusée : jamais recréée', async () => {
  for (const how of ['delete', 'detach', 'opt-out']) {
    const course = await publish(coach)
    const user = await person('A')
    await book(user, course, [course.id], how === 'opt-out')
    await moveTo(course.id, -2)
    await markAll(coach, course.id, 'present', user)
    const [workout] = await linked(user, course.id)
    if (how === 'opt-out') assert.equal(workout, undefined)
    if (how === 'delete') await sql('DELETE FROM workouts WHERE id = $1', [workout.id])
    if (how === 'detach') await call(user, 'detach_group_class_workout', { p_workout_id: workout.id })
    await call(null, 'process_group_class_jobs')
    await markAll(coach, course.id, 'absent', user)
    await markAll(coach, course.id, 'present', user)
    assert.equal((await linked(user, course.id)).length, 0, how)
  }
})

test('« Tu y étais ? » : fenêtre de 7 jours, l’appel du coach prime', async () => {
  const course = await publish(coach)
  const user = await person('A')
  await book(user, course)
  const answer = (present) => call(user, 'confirm_my_attendance', { p_session_id: course.id, p_present: present })
  assert.equal((await answer(true)).error, 'not_open_yet')
  await moveTo(course.id, -3)
  await answer(true)
  assert.equal((await linked(user, course.id)).length, 1)
  await markAll(coach, course.id, 'absent', user)
  assert.equal((await linked(user, course.id)).length, 0)
  assert.equal((await answer(true)).error, 'already_answered')
  await moveTo(course.id, -24 * 8)
  assert.equal((await answer(true)).error, 'closed')
})

test('QR : sans réservation, au-delà des places, dans sa fenêtre, renouvelable', async () => {
  const course = await publish(coach, { capacity: 1 })
  const [a, b] = [await person('A'), await person('B')]
  await book(a, course)
  const token = async () =>
    (await call(coach, 'list_group_class_attendees', { p_session_id: course.id })).check_in_token
  const scan = async (user, value) => call(user, 'check_in_with_qr', { p_token: value ?? (await token()) })
  assert.equal((await scan(b)).error, 'outside_window')
  await moveTo(course.id, 0.3)
  const old = await token()
  assert.equal((await scan(b)).title, 'Cardio chorégraphié')
  const row = await statusOf(b, course.id)
  assert.deepEqual([row.status, row.attendance, row.attendance_source], ['confirmed', 'present', 'qr'])
  await call(coach, 'rotate_group_class_check_in', { p_session_id: course.id })
  assert.equal((await scan(a, old)).error, 'refused')
  assert.equal((await scan(coach)).error, 'refused')
})

test('fusion d’une saisie manuelle, ou garder les deux', async () => {
  for (const merge of [true, false]) {
    const course = await publish(coach)
    const user = await person('A')
    await book(user, course)
    await moveTo(course.id, -2)
    const session = await one('SELECT * FROM group_class_sessions WHERE id = $1', [course.id])
    const manual = await insertWorkout(user, {
      title: 'Cardio', started_at: session.starts_at, ended_at: new Date(session.starts_at.getTime() + 60_000),
    })
    assert.equal(manual.group_class_session_id, null)
    await markAll(coach, course.id, 'present', user)
    const candidate = async () => (await call(user, 'get_my_group_class_bookings')).bookings[0].merge_candidate
    assert.equal((await candidate()).id, manual.id)
    await call(user, 'merge_group_class_workout', { p_session_id: course.id, p_workout_id: manual.id, p_merge: merge })
    assert.equal(await candidate(), null)
    const rows = await sql('SELECT * FROM workouts WHERE user_id = $1 ORDER BY title', [user])
    assert.equal(rows.length, merge ? 1 : 2)
    if (merge) assert.deepEqual([rows[0].id, rows[0].ended_at], [manual.id, session.ends_at])
  }
})

test('récap : comparaison avec mes seules venues au même cours', async () => {
  const course = await publish(coach, { dates: [dateIn(3), dateIn(4), dateIn(5), dateIn(6)] })
  const [user, other] = [await person('A'), await person('B')]
  const ids = course.sessions.map((s) => s.id)
  for (const who of [user, other]) await book(who, course, ids)
  for (const [index, hours] of [-60, -40, -20].entries()) {
    await moveTo(ids[index], hours)
    for (const who of [user, other]) {
      await sql(`UPDATE group_class_bookings SET attendance = 'present', attendance_source = 'coach' WHERE session_id = $1 AND user_id = $2`, [ids[index], who])
    }
  }
  await call(null, 'process_group_class_jobs')
  const heart = async (who, session, bpm) =>
    sql('INSERT INTO workout_heart_rate (workout_id, avg_bpm, max_bpm) VALUES ($1, $2, $3)', [(await linked(who, session))[0].id, bpm, bpm + 20])
  await heart(user, ids[0], 154)
  await heart(user, ids[2], 148)
  await heart(other, ids[1], 99)
  const recap = await call(user, 'get_group_class_workout', { p_workout_id: (await linked(user, ids[2]))[0].id })
  assert.equal(recap.visit_count, 3)
  assert.deepEqual(recap.previous.map((p) => p.avg_bpm), [null, 154])
  assert.equal(recap.next.id, ids[3])
  assert.deepEqual(await call(other, 'get_group_class_workout', { p_workout_id: (await linked(user, ids[2]))[0].id }), { linked: false })
})

test('coach du participant : alerte, sauf si c’est le coach du cours', async () => {
  const course = await publish(coach)
  const user = await person('A')
  const other = await person('Autre coach', 'coach')
  await sql(`INSERT INTO coach_clients (coach_id, athlete_id, status) VALUES ($1, $3, 'active'), ($2, $3, 'active')`, [coach, other, user]).catch(async () => {
    // Un seul coach actif autorisé : ne garder que le coach du cours.
    await sql(`INSERT INTO coach_clients (coach_id, athlete_id, status) VALUES ($1, $2, 'active')`, [coach, user])
  })
  await book(user, course)
  await moveTo(course.id, -2)
  await markAll(coach, course.id, 'present', user)
  const events = await sql(`SELECT coach_id FROM coach_events WHERE athlete_id = $1 AND kind = 'workout_completed'`, [user])
  assert.ok(events.every((event) => event.coach_id !== coach))
  await insertWorkout(user, { title: 'Libre', started_at: new Date(Date.now() - 100 * HOUR), ended_at: new Date(Date.now() - 99 * HOUR) })
  const after_ = await sql(`SELECT coach_id FROM coach_events WHERE athlete_id = $1 AND coach_id = $2 AND kind = 'workout_completed'`, [user, coach])
  assert.equal(after_.length, 1)
})

test('rappel la veille : une fois, jamais pour une réservation récente ou refusée', async () => {
  const course = await publish(coach, { capacity: 5 })
  const [early, late, silent] = [await person('A'), await person('B'), await person('C')]
  for (const user of [early, late, silent]) await book(user, course)
  await call(silent, 'set_group_class_reminders', { p_enabled: false })
  await moveTo(course.id, 20)
  await sql(`UPDATE group_class_bookings SET booked_at = now() - interval '3 days' WHERE session_id = $1 AND user_id <> $2`, [course.id, late])
  await call(null, 'process_group_class_jobs')
  await call(null, 'process_group_class_jobs')
  assert.deepEqual(await Promise.all([early, late, silent].map(async (u) => (await mails(u, 'reminder')).length)), [1, 0, 0])
})

test('event trigger et tâche planifiée ensemble : un message n’est réservé qu’une fois', async () => {
  const course = await publish(coach)
  const user = await person('A')
  await book(user, course)
  const [{ id }] = await mails(user, 'booked')
  const claims = await Promise.all(
    Array.from({ length: 20 }, () => sql('SELECT * FROM claim_group_class_notifications($1)', [id])),
  )
  assert.equal(claims.flat().length, 1)
  await sql(`UPDATE group_class_notifications SET locked_until = now() - interval '1 minute', attempts = 5 WHERE id = $1`, [id])
  assert.equal((await sql('SELECT * FROM claim_group_class_notifications($1)', [id])).length, 0)
})

test('compte du coach supprimé : inscrits prévenus, historique intact', async () => {
  const gone = await person('Sami', 'coach')
  const course = await publish(gone, { dates: [dateIn(3), dateIn(10)], description: 'Privé' })
  const user = await person('A')
  await book(user, course, course.sessions.map((s) => s.id))
  await moveTo(course.id, -2)
  await markAll(gone, course.id, 'present', user)
  assert.match(
    await sql(`UPDATE profiles SET role = 'athlete' WHERE id = $1`, [gone]).then(() => '', (e) => e.message),
    /coach_has_group_classes/,
  )
  await sql('DELETE FROM auth.users WHERE id = $1', [gone])
  const sent = await mails(user, 'cancelled')
  assert.equal(sent[0].payload.items[0].coach_name, 'Sami')
  const [workout] = await linked(user, course.id)
  const recap = await call(user, 'get_group_class_workout', { p_workout_id: workout.id })
  assert.deepEqual([recap.title, recap.coach_name, recap.next], ['Cardio chorégraphié', null, null])
  const left = await one('SELECT coach_id, description FROM group_classes WHERE id = $1', [course.class_id])
  assert.deepEqual(left, { coach_id: null, description: '' })
})

test('compte d’un participant supprimé : sa place va au suivant', async () => {
  const course = await publish(coach, { capacity: 1 })
  const [a, b] = [await person('A'), await person('B')]
  await book(a, course)
  await book(b, course)
  await moveTo(course.id, 30)
  await sql('DELETE FROM auth.users WHERE id = $1', [a])
  assert.equal((await statusOf(b, course.id)).status, 'confirmed')
  // Compte avec une séance de cours dans l'historique.
  await moveTo(course.id, -2)
  await markAll(coach, course.id, 'present', b)
  await sql('DELETE FROM auth.users WHERE id = $1', [b])
  assert.equal((await sql('SELECT 1 FROM workouts WHERE user_id = $1', [b])).length, 0)
})

test('limite de 30 réservations par heure', async () => {
  const course = await publish(coach)
  const user = await person('A')
  let last
  for (let i = 0; i < 31; i += 1) last = await book(user, course)
  assert.equal(last.error, 'rate_limited')
})

test('réserver ne consomme pas le programme actif du compte gratuit', async () => {
  const user = await person('A')
  await sql(
    `INSERT INTO scheduled_sessions (user_id, title, recurrence_type, scheduled_date, start_date, is_active)
     VALUES ($1, 'Full body', 'once', current_date, current_date, true)`, [user])
  assert.equal((await book(user, await publish(coach))).results[0].status, 'confirmed')
})

test('lectures coach et export', async () => {
  const course = await publish(coach, { capacity: 4 })
  const user = await person('')
  await book(user, course)
  const list = await call(coach, 'get_my_group_classes', { p_from: new Date().toISOString(), p_to: new Date(Date.now() + 30 * 24 * HOUR).toISOString() })
  assert.ok(list.sessions.some((s) => s.id === course.id && s.confirmed === 1))
  assert.ok(list.new_bookings >= 1)
  await call(coach, 'mark_group_classes_seen')
  assert.equal((await call(coach, 'get_my_group_classes', { p_from: new Date().toISOString(), p_to: new Date().toISOString() })).new_bookings, 0)
  assert.equal((await call(coach, 'list_group_class_attendees', { p_session_id: course.id })).attendees[0].name, 'Participant 1')
  assert.equal((await call(user, 'export_my_group_class_data')).bookings.length, 1)
  assert.ok((await call(coach, 'export_my_group_class_data')).classes.length >= 1)
})

const PAY = 'https://pay.example/lea'
const mine = async (user, session) =>
  (await call(user, 'get_my_group_class_bookings')).bookings.find((item) => item.id === session)
const declare = (user, session, declared = true) =>
  call(user, 'declare_group_class_payment', { p_session_id: session, p_declared: declared })
const setPaid = async (who, user, session, paid = true) =>
  call(who, 'set_group_class_payment', { p_booking_id: (await statusOf(user, session)).id, p_paid: paid })

test('lien de paiement : réservé aux inscrits confirmés', async () => {
  const course = await publish(coach, { capacity: 1, price_label: '12 €', payment_url: PAY, payment_note: 'Ou espèces' })
  const [a, b, stranger] = [await person('A'), await person('B'), await person('C')]
  await book(a, course)
  await book(b, course)
  for (const user of [null, stranger, a]) {
    const page = await call(user, 'get_public_group_class', { p_token: course.share_token })
    assert.ok(!JSON.stringify(page).includes('pay.example') && !JSON.stringify(page).includes('espèces'))
    assert.equal(page.payment_direct, true)
  }
  const confirmed = await mine(a, course.id)
  assert.deepEqual([confirmed.payment_url, confirmed.payment_note, confirmed.payment_status], [PAY, 'Ou espèces', null])
  const waiting = await mine(b, course.id)
  assert.deepEqual([waiting.payment_url, waiting.payment_note], [null, null])
  assert.equal((await mails(a, 'booked'))[0].payload.items[0].payment_url, PAY)
  assert.equal((await mails(b, 'booked'))[0].payload.items[0].payment_url, null)
  assert.equal((await declare(b, course.id)).error, 'not_found')
  assert.equal((await declare(stranger, course.id)).error, 'not_found')
  await call(a, 'cancel_group_class_booking', { p_session_id: course.id })
  assert.equal((await mine(a, course.id)).payment_url, null)
})

test('lien de paiement : https seulement, effaçable, et un ancien formulaire ne l’efface pas', async () => {
  const input = { title: 'Yoga', dates: [dateIn(3)], local_time: '19:00', duration_minutes: 60, capacity: 5 }
  for (const url of ['http://pay.example', 'javascript:alert(1)', 'https://a b', `https://a/${'x'.repeat(500)}`]) {
    assert.equal(
      (await call(coach, 'publish_group_class', { p_input: { ...input, payment_url: url } })).error,
      'invalid_payment_url',
    )
  }
  const course = await publish(coach, { payment_url: PAY, payment_required: true })
  const change = (p_changes) => call(coach, 'update_group_class', { p_class_id: course.class_id, p_changes })
  const read = async () => call(coach, 'get_group_class', { p_class_id: course.class_id })
  await change({ title: 'Renommé', price_label: '10 €' })
  assert.deepEqual([(await read()).payment_url, (await read()).payment_required], [PAY, true])
  assert.equal((await change({ payment_url: 'http://x' })).error, 'invalid_payment_url')
  // Sans moyen de payer, l'entrée ne peut pas rester fermée.
  await change({ payment_url: '' })
  assert.deepEqual([(await read()).payment_url, (await read()).payment_required], [null, false])
})

test('paiement : la personne signale, seul le coach du cours confirme', async () => {
  const course = await publish(coach, { payment_note: 'Virement' })
  const [user, other] = [await person('A'), await person('Autre', 'coach')]
  await book(user, course)
  const state = async () => (await statusOf(user, course.id)).payment_status
  await declare(user, course.id)
  assert.equal(await state(), 'declared')
  await declare(user, course.id, false)
  assert.equal(await state(), null)
  for (const who of [user, other]) assert.equal((await setPaid(who, user, course.id)).error, 'not_found')
  assert.equal(await state(), null)
  await setPaid(coach, user, course.id)
  const seen = await call(coach, 'list_group_class_attendees', { p_session_id: course.id })
  assert.deepEqual([seen.payment_tracked, seen.attendees[0].payment_status], [true, 'paid'])
  // Un « payé » du coach ne se défait ni par la personne, ni par une annulation suivie d'un retour.
  await declare(user, course.id, false)
  await declare(user, course.id)
  await call(user, 'cancel_group_class_booking', { p_session_id: course.id })
  await book(user, course)
  assert.equal(await state(), 'paid')
  assert.equal((await call(user, 'export_my_group_class_data')).bookings[0].payment_status, 'paid')
  await setPaid(coach, user, course.id, false)
  assert.equal(await state(), null)
  // Cours sans moyen de payer : rien à signaler.
  const free = await publish(coach)
  await book(user, free)
  assert.equal((await declare(user, free.id)).error, 'not_found')
})

test('paiement demandé : la visio reste cachée jusqu’à la validation du coach', async () => {
  const visio = 'https://visio.example/salle'
  const course = await publish(coach, { online_url: visio, venue: '', payment_url: PAY, payment_required: true })
  const user = await person('A')
  await book(user, course)
  assert.equal((await mine(user, course.id)).online_url, null)
  await declare(user, course.id)
  assert.ok(!JSON.stringify(await call(user, 'get_my_group_class_bookings')).includes(visio))
  await setPaid(coach, user, course.id)
  assert.equal((await mine(user, course.id)).online_url, visio)
  await setPaid(coach, user, course.id, false)
  assert.equal((await mine(user, course.id)).online_url, null)
  // Facultatif : le lien reste visible sans paiement.
  await call(coach, 'update_group_class', { p_class_id: course.class_id, p_changes: { payment_required: false } })
  assert.equal((await mine(user, course.id)).online_url, visio)
})

test('compte du coach supprimé : le moyen de payer disparaît', async () => {
  const gone = await person('Sami', 'coach')
  const course = await publish(gone, { payment_url: PAY, payment_note: 'IBAN', payment_required: true })
  await sql('DELETE FROM auth.users WHERE id = $1', [gone])
  assert.deepEqual(
    await one('SELECT payment_url, payment_note, payment_required FROM group_classes WHERE id = $1', [course.class_id]),
    { payment_url: null, payment_note: null, payment_required: false },
  )
})

// ---------------------------------------------------------------------------
// Live et invités
// ---------------------------------------------------------------------------

const openLive = () => sql('UPDATE group_class_settings SET live_ready = true, live_enabled = true')
const subscribe = (user, status = 'active') =>
  sql(
    `INSERT INTO coach_subscriptions (user_id, status, stripe_subscription_id) VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET status = EXCLUDED.status`,
    [user, status, `sub_${user}`],
  )
const LIVE = { live: true, venue: '', capacity: 5 }
async function publishLive(overrides = {}) {
  await openLive()
  await subscribe(coach)
  return publish(coach, { ...LIVE, ...overrides })
}
const live = (user, session, extra = {}) => call(user, 'group_class_live', { p_session_id: session, ...extra })
const act = (user, session, action, input = {}, token = null) =>
  call(user, 'group_class_live_act', { p_session_id: session, p_action: action, p_input: input, p_guest_token: token })
const media = (op, input) => call(null, 'group_class_live_media', { p_op: op, p_input: input })
const guest = (action, input) => call(null, 'group_class_guest', { p_action: action, p_input: input })
const bookGuest = (course, name = 'Nadia', email = `${randomUUID()}@example.com`) =>
  guest('book', { share_token: course.share_token, session_id: course.id, first_name: name, email })
const join = async (session, who) => {
  const result = await media('join', { session_id: session, accept_rules: true, ...who })
  assert.ok(result.connection_id, JSON.stringify(result))
  return result.connection_id
}
const send = (session, who, connection, kind) =>
  media('save', {
    session_id: session, connection_id: connection, kind, ...who,
    value: { session: `cf-${connection}-${kind}`, track: `${kind}-${connection}` },
  })
const ping = (user, session, connection, report = {}, token = null) =>
  live(user, session, { p_connection_id: connection, p_report: report, p_guest_token: token })
/** Fait comme si l'appareil n'avait rien dit depuis `seconds`. */
const silence = (connection, seconds) =>
  sql(`UPDATE group_class_live_visits SET last_seen_at = now() - $2 * interval '1 second' WHERE id = $1`, [connection, seconds])

test('live : réservé aux coachs abonnés, interrupteur, 50 places, adresse par séance', async () => {
  const input = { title: 'Live', dates: [dateIn(3)], local_time: '19:00', duration_minutes: 60, capacity: 5, live: true }
  const lea = await person('Lea', 'coach')
  const attempt = async (user, extra = {}) => call(user, 'publish_group_class', { p_input: { ...input, ...extra } })
  await sql('UPDATE group_class_settings SET live_ready = false, live_enabled = false')
  assert.equal((await attempt(lea)).reason, 'not_ready')
  await sql('UPDATE group_class_settings SET live_ready = true')
  assert.equal((await attempt(lea)).reason, 'closed')
  // L'administrateur essaie avant l'ouverture.
  assert.ok((await attempt(await person('Admin', 'admin'))).class_id)
  await openLive()
  assert.equal((await attempt(lea)).reason, 'subscription_required')
  await subscribe(lea, 'canceled')
  assert.equal((await attempt(lea)).error, 'live_not_available')
  await subscribe(lea)
  assert.equal((await attempt(lea, { capacity: 51 })).error, 'live_capacity')
  // L'adresse d'un live ne se colle pas à la main.
  assert.equal((await attempt(lea, { live: false, online_url: `https://rcoach.fr/live/${randomUUID()}` })).error, 'invalid_url')

  const course = await attempt(lea, { dates: [dateIn(3), dateIn(10)] })
  assert.equal((await call(lea, 'extend_group_class', { p_class_id: course.class_id, p_dates: [dateIn(17)] })).added, 1)
  const rows = await sql('SELECT id, live_enabled, online_url FROM group_class_sessions WHERE class_id = $1', [course.class_id])
  assert.equal(rows.length, 3)
  for (const row of rows) assert.deepEqual([row.live_enabled, row.online_url], [true, `https://rcoach.fr/live/${row.id}`])
  // Abonnement arrêté : les dates publiées restent, aucune nouvelle.
  await subscribe(lea, 'canceled')
  assert.equal((await call(lea, 'extend_group_class', { p_class_id: course.class_id, p_dates: [dateIn(24)] })).error, 'live_not_available')
})

test('live : une ancienne app garde le live, ou le remplace par un lien', async () => {
  const course = await publishLive({ dates: [dateIn(5), dateIn(12)] })
  const edit = (p_changes, p_scope = 'following') =>
    call(coach, 'update_group_class_sessions', { p_session_id: course.id, p_scope, p_changes })
  const rows = () => sql('SELECT id, live_enabled, online_url FROM group_class_sessions WHERE class_id = $1 ORDER BY starts_at', [course.class_id])
  await edit({ online_url: `https://rcoach.fr/live/${course.id}`, local_time: '18:00' })
  for (const row of await rows()) assert.deepEqual([row.live_enabled, row.online_url], [true, `https://rcoach.fr/live/${row.id}`])
  assert.equal((await edit({ capacity: 60 })).error, 'live_capacity')
  await edit({ online_url: 'https://zoom.example/1' }, 'one')
  assert.deepEqual((await rows()).map((r) => r.live_enabled), [false, true])
  assert.equal((await rows())[0].online_url, 'https://zoom.example/1')
  await edit({ live: true }, 'one')
  assert.equal((await rows())[0].online_url, `https://rcoach.fr/live/${course.id}`)
  // Retour sur place.
  await edit({ live: false, online_url: null, venue: 'Studio' }, 'one')
  assert.deepEqual([(await rows())[0].live_enabled, (await rows())[0].online_url], [false, null])
})

test('live : qui entre, et quand', async () => {
  const course = await publishLive({ capacity: 1, payment_url: PAY, payment_required: true })
  const [a, waiting, stranger] = [await person('A'), await person('B'), await person('C')]
  await book(a, course)
  await book(waiting, course)
  const gate = async (user) => (await live(user, course.id)).gate
  assert.deepEqual([await gate(a), await gate(waiting), await gate(stranger), await gate(null)], ['payment', 'waitlisted', 'none', 'none'])
  assert.equal((await media('join', { session_id: course.id, user_id: a, accept_rules: true })).gate, 'payment')
  await setPaid(coach, a, course.id)
  assert.deepEqual([await gate(a), await gate(coach)], ['too_early', 'too_early'])
  await moveTo(course.id, 0.4)
  assert.deepEqual([await gate(a), await gate(coach)], ['too_early', 'open'])
  await moveTo(course.id, 0.2)
  assert.equal(await gate(a), 'open')
  for (const user of [waiting, stranger]) {
    assert.equal((await media('join', { session_id: course.id, user_id: user, accept_rules: true })).error, 'live_closed')
  }
  assert.equal((await media('join', { session_id: course.id, user_id: a })).error, 'rules_required')
  await join(course.id, { user_id: a })
  // Règles acceptées une fois pour toutes.
  assert.ok((await media('join', { session_id: course.id, user_id: a })).connection_id)
  // Après la fin : la personne déjà venue peut revenir, puis tout ferme.
  await moveTo(course.id, -1.2)
  assert.equal(await gate(a), 'open')
  await moveTo(course.id, -1.6)
  assert.deepEqual([await gate(a), await gate(coach)], ['ended', 'ended'])
})

test('live : un participant ne reçoit ni la vidéo, ni le nom, ni l’existence des autres', async () => {
  const course = await publishLive()
  const [karim, ines] = [await person('Karim'), await person('Inès')]
  await book(karim, course)
  await book(ines, course)
  await moveTo(course.id, 0)
  const lea = { user_id: coach }
  const [leaId, karimId, inesId] = [
    await join(course.id, lea), await join(course.id, { user_id: karim }), await join(course.id, { user_id: ines }),
  ]
  await send(course.id, lea, leaId, 'camera')
  await ping(coach, course.id, leaId, { camera: `camera-${leaId}` })
  // Avant « Démarrer » : ni image du coach, ni envoi.
  assert.equal((await ping(karim, course.id, karimId)).coach, null)
  assert.equal((await media('publish', { session_id: course.id, user_id: karim, connection_id: karimId, kind: 'camera' })).error, 'not_allowed')
  assert.equal((await media('targets', { session_id: course.id, user_id: karim, connection_id: karimId, tracks: [] })).error, 'not_allowed')

  assert.equal((await act(karim, course.id, 'start')).error, 'invalid_input')
  assert.equal((await act(coach, course.id, 'start')).ok, true)
  assert.equal((await ping(karim, course.id, karimId)).coach.camera, `camera-${leaId}`)
  await send(course.id, { user_id: ines }, inesId, 'camera')
  await ping(ines, course.id, inesId, { camera: `camera-${inesId}` })

  const seen = JSON.stringify(await ping(karim, course.id, karimId))
  assert.ok(!seen.includes(inesId) && !seen.includes('Inès') && !seen.includes('people'))
  const wanted = [
    { connection_id: inesId, kind: 'camera', track: `camera-${inesId}` },
    { connection_id: leaId, kind: 'camera', track: `camera-${leaId}` },
  ]
  const targets = async (user, connection) =>
    (await media('targets', { session_id: course.id, user_id: user, connection_id: connection, tracks: wanted })).tracks.map((t) => t.connection_id)
  assert.deepEqual(await targets(karim, karimId), [leaId])
  assert.deepEqual(await targets(coach, leaId), [inesId])
  // La connexion d'une autre personne ne s'emprunte pas.
  assert.equal((await media('targets', { session_id: course.id, user_id: karim, connection_id: leaId, tracks: wanted })).error, 'live_closed')
  assert.equal((await ping(karim, course.id, leaId)).connection, 'missing')

  // Micro : fermé jusqu'à l'accord du coach. Caméra : le coach peut la couper.
  const publishKind = (kind) => media('publish', { session_id: course.id, user_id: karim, connection_id: karimId, kind })
  const bookingId = (await statusOf(karim, course.id)).id
  assert.equal((await publishKind('mic')).error, 'not_allowed')
  await act(karim, course.id, 'hand', { up: true })
  const person1 = (await ping(coach, course.id, leaId)).people.find((p) => p.booking_id === bookingId)
  assert.ok(person1.hand_at)
  await act(coach, course.id, 'mic', { booking_id: bookingId, open: true })
  assert.equal((await publishKind('mic')).ok, true)
  assert.equal((await ping(karim, course.id, karimId)).me.hand, false)
  await act(coach, course.id, 'camera', { booking_id: bookingId, blocked: true })
  assert.equal((await publishKind('camera')).error, 'not_allowed')
})

test('live : un seul appareil, retrait immédiat, coupure chez le prestataire', async () => {
  const course = await publishLive()
  const user = await person('Hugo')
  await book(user, course)
  await moveTo(course.id, 0)
  await act(coach, course.id, 'start')
  const first = await join(course.id, { user_id: user })
  await media('save', { session_id: course.id, user_id: user, connection_id: first, kind: 'receive', value: { session: 'cf-1' } })
  const second = await join(course.id, { user_id: user })
  assert.equal((await ping(user, course.id, first)).connection, 'replaced')
  assert.equal((await ping(user, course.id, second)).connection, 'ok')
  assert.deepEqual((await media('cut', { session_id: course.id })).media, [{ receive: { session: 'cf-1' } }])
  assert.deepEqual((await media('cut', { session_id: course.id })).media, [])

  const booking = (await statusOf(user, course.id)).id
  await act(coach, course.id, 'remove', { booking_id: booking, block: true })
  assert.deepEqual([(await ping(user, course.id, second)).gate, (await ping(user, course.id, second)).connection], ['removed', 'removed'])
  assert.equal((await media('join', { session_id: course.id, user_id: user, accept_rules: true })).gate, 'removed')
  // Bloqué pour tous les cours de ce coach, jusqu'au déblocage.
  const other = await publish(coach)
  assert.equal((await book(user, other)).error, 'invalid_link')
  assert.equal((await call(user, 'get_public_group_class', { p_token: other.share_token })).error, 'invalid_link')
  assert.equal((await call(coach, 'list_group_class_attendees', { p_session_id: course.id })).attendees[0].blocked, true)
  await act(coach, course.id, 'unblock', { booking_id: booking })
  assert.equal((await book(user, other)).results[0].status, 'confirmed')
})

test('live : bloquer son coach libère toutes ses places', async () => {
  const [course, later] = [await publishLive({ capacity: 1 }), await publish(coach, { capacity: 1 })]
  const [user, next] = [await person('A'), await person('B')]
  await book(user, course)
  await book(user, later)
  await book(next, later)
  assert.equal((await act(user, course.id, 'block_coach')).ok, true)
  assert.equal((await statusOf(user, later.id)).status, 'cancelled_by_user')
  assert.equal((await statusOf(next, later.id)).status, 'confirmed')
  assert.equal((await book(user, course)).error, 'invalid_link')
})

test('présence : moitié de la durée, jamais absent, l’appel du coach l’emporte', async () => {
  const course = await publishLive()
  const people = Object.fromEntries(await Promise.all(['half', 'short', 'called', 'away'].map(async (n) => [n, await person(n)])))
  for (const user of Object.values(people)) await book(user, course)
  await moveTo(course.id, -0.75)
  await act(coach, course.id, 'start')
  await sql(`UPDATE group_class_sessions SET live_started_at = starts_at WHERE id = $1`, [course.id])
  const visit = async (user, ...parts) => {
    for (const seconds of parts) {
      const id = await join(course.id, { user_id: user })
      await sql('UPDATE group_class_live_visits SET seconds = $2, total_seconds = $2 WHERE id = $1', [id, seconds])
    }
  }
  await visit(people.half, 900, 480)
  await visit(people.short, 600)
  await visit(people.called, 2000)
  await markAll(coach, course.id, 'absent', people.called)
  assert.equal((await act(coach, course.id, 'end')).ok, true)
  const result = async (name) => {
    const row = await statusOf(people[name], course.id)
    return [row.attendance, row.attendance_source, row.live_seconds]
  }
  assert.deepEqual(await result('half'), ['present', 'live', 1380])
  assert.deepEqual(await result('short'), [null, null, 600])
  assert.deepEqual(await result('called'), ['absent', 'coach', 2000])
  assert.deepEqual(await result('away'), [null, null, null])
  assert.ok(Number((await one('SELECT live_gb FROM group_class_sessions WHERE id = $1', [course.id])).live_gb) > 0)
  // La séance d'historique arrive à l'heure de fin.
  assert.equal((await linked(people.half, course.id)).length, 0)
  await moveTo(course.id, -1.01)
  await call(null, 'process_group_class_jobs')
  assert.equal((await linked(people.half, course.id)).length, 1)
})

test('présence : durée comptée par le serveur, perte de réseau bornée', async () => {
  const course = await publishLive()
  const user = await person('A')
  await book(user, course)
  await moveTo(course.id, -0.5)
  const id = await join(course.id, { user_id: user })
  const seconds = async () => Math.round((await one('SELECT seconds FROM group_class_live_visits WHERE id = $1', [id])).seconds)
  await silence(id, 10)
  await ping(user, course.id, id)
  assert.equal(await seconds(), 0) // pas encore démarré
  await act(coach, course.id, 'start')
  await sql(`UPDATE group_class_sessions SET live_started_at = starts_at WHERE id = $1`, [course.id])
  await silence(id, 10)
  await ping(user, course.id, id)
  assert.equal(await seconds(), 10)
  await silence(id, 600)
  await ping(user, course.id, id)
  assert.equal(await seconds(), 40)
})

test('live oublié fermé, live jamais démarré sans présence, plafond', async () => {
  const [forgotten, never] = [await publishLive(), await publishLive()]
  const user = await person('A')
  await book(user, forgotten)
  await book(user, never)
  await moveTo(forgotten.id, 0)
  await moveTo(never.id, 0)
  await act(coach, forgotten.id, 'start')
  for (const course of [forgotten, never]) {
    const id = await join(course.id, { user_id: user })
    await sql('UPDATE group_class_live_visits SET seconds = 3000 WHERE id = $1', [id])
    await moveTo(course.id, -1.6)
  }
  await sql(`UPDATE group_class_sessions SET live_started_at = starts_at WHERE id = $1`, [forgotten.id])
  await call(null, 'process_group_class_jobs')
  assert.equal((await statusOf(user, forgotten.id)).attendance_source, 'live')
  assert.equal((await statusOf(user, never.id)).attendance, null)
  assert.equal((await one(`SELECT count(*)::int AS n FROM group_class_live_visits WHERE session_id = $1 AND closed_at IS NULL`, [forgotten.id])).n, 0)

  const [running, blocked] = [await publishLive(), await publishLive()]
  await moveTo(running.id, 0)
  await moveTo(blocked.id, 0)
  await act(coach, running.id, 'start')
  await sql('UPDATE group_class_settings SET live_monthly_gb = 0')
  assert.equal((await act(coach, blocked.id, 'start')).error, 'live_unavailable')
  assert.equal((await live(coach, running.id)).gate, 'open')
  await sql('UPDATE group_class_settings SET live_monthly_gb = 900')
})

test('lien de secours : pendant le cours, visible des inscrits, sans présence automatique', async () => {
  const course = await publishLive()
  const user = await person('A')
  await book(user, course)
  await moveTo(course.id, -0.1)
  await act(coach, course.id, 'start')
  const id = await join(course.id, { user_id: user })
  assert.equal((await act(coach, course.id, 'fallback', { url: 'http://zoom' })).error, 'invalid_url')
  assert.equal((await act(user, course.id, 'fallback', { url: 'https://zoom.example/1' })).error, 'invalid_input')
  assert.equal((await act(coach, course.id, 'fallback', { url: 'https://zoom.example/1' })).ok, true)
  const state = await ping(user, course.id, id)
  assert.deepEqual([state.gate, state.online_url, state.connection], ['external', 'https://zoom.example/1', 'ended'])
  assert.equal((await mine(user, course.id)).online_url, 'https://zoom.example/1')
  assert.equal((await statusOf(user, course.id)).attendance, null)
})

test('programme : étape, pause et reprise', async () => {
  const course = await publishLive()
  await moveTo(course.id, 0)
  assert.equal((await act(coach, course.id, 'step', { index: 1 })).error, 'invalid_input')
  await act(coach, course.id, 'start')
  await act(coach, course.id, 'step', { index: 2 })
  const step = async () => (await live(coach, course.id)).step
  assert.equal((await step()).index, 2)
  await sql(`UPDATE group_class_sessions SET live_state = jsonb_set(live_state, '{step,at}', to_jsonb(now() - interval '60 seconds')) WHERE id = $1`, [course.id])
  await act(coach, course.id, 'pause', { paused: true })
  const paused = await step()
  assert.equal(Math.round((Date.parse(paused.paused_at) - Date.parse(paused.at)) / 1000), 60)
  await act(coach, course.id, 'pause', { paused: false })
  const resumed = await step()
  assert.equal(resumed.paused_at, undefined)
  assert.equal(Math.round((Date.now() - Date.parse(resumed.at)) / 1000), 60)
})

test('invité : réserve avec un email, reçoit son lien, occupe une place', async () => {
  const course = await publishLive({ capacity: 2 })
  const booked = await bookGuest(course, 'Nadia', 'Nadia@Example.com')
  assert.equal(booked.status, 'confirmed')
  const guestRow = await one('SELECT * FROM group_class_guests WHERE token = $1', [booked.guest_token])
  const [mail] = await sql('SELECT * FROM group_class_notifications WHERE guest_id = $1', [guestRow.id])
  assert.deepEqual([mail.user_id, mail.payload.guest.email, mail.payload.guest.token], [null, 'nadia@example.com', booked.guest_token])
  // Même adresse : le lien n'est pas montré, il repart par email.
  assert.deepEqual(await bookGuest(course, 'X', 'nadia@example.com'), { status: 'already' })
  assert.equal((await bookGuest(course, 'X', 'pas-un-email')).error, 'invalid_email')
  assert.equal((await bookGuest(course, ' ')).error, 'name_required')
  assert.equal((await bookGuest(course, 'Tom')).status, 'confirmed')
  assert.equal((await bookGuest(course, 'Zoé')).error, 'full')

  // Une ancienne app affiche l'invité comme un inscrit, par sa réservation.
  const seen = await call(coach, 'list_group_class_attendees', { p_session_id: course.id })
  assert.deepEqual(seen.attendees.map((p) => [p.name, p.guest, p.status]), [['Nadia', true, 'confirmed'], ['Tom', true, 'confirmed']])
  assert.ok(seen.attendees.every((p) => p.booking_id))
  assert.ok(!JSON.stringify(seen).includes('nadia@example.com'))

  const state = await live(null, course.id, { p_guest_token: booked.guest_token })
  assert.deepEqual([state.role, state.gate, state.me.name], ['guest', 'too_early', 'Nadia'])
  assert.deepEqual(await guest('cancel', { guest_token: booked.guest_token }), { late: false })
  assert.equal((await live(null, course.id, { p_guest_token: booked.guest_token })).gate, 'none')
  // Revenir donne un nouveau lien.
  const again = await bookGuest(course, 'Nadia', 'nadia@example.com')
  assert.notEqual(again.guest_token, booked.guest_token)
  assert.equal((await live(null, course.id, { p_guest_token: booked.guest_token })).role, null)
})

test('invité : appel, annulation du cours et retrait ne cassent rien', async () => {
  const course = await publishLive()
  const { guest_token: token } = await bookGuest(course, 'Nadia')
  await book(await person('A'), course)
  const { id } = await one('SELECT b.id FROM group_class_bookings b JOIN group_class_guests g ON g.id = b.guest_id WHERE g.token = $1', [token])
  await setPaidBooking(id)
  await moveTo(course.id, -1.01)
  assert.equal((await call(coach, 'set_group_class_attendance', { p_session_id: course.id, p_booking_ids: [id], p_attendance: 'present' })).ok, true)
  await call(null, 'process_group_class_jobs')
  assert.equal((await one('SELECT attendance FROM group_class_bookings WHERE id = $1', [id])).attendance, 'present')
  assert.ok(Array.isArray((await call(coach, 'get_group_class', { p_class_id: course.class_id })).regulars))

  const next = await publishLive()
  await bookGuest(next)
  await bookGuest(next)
  assert.equal((await call(coach, 'update_group_class_sessions', { p_session_id: next.id, p_scope: 'one', p_cancel: true })).people, 2)
})
const setPaidBooking = (id) => call(coach, 'set_group_class_payment', { p_booking_id: id, p_paid: true })

test('invité : demande d’entrée, accord du coach, réglages', async () => {
  const course = await publishLive({ capacity: 1 })
  const ask = (name = 'Tom') => guest('request', { session_id: course.id, first_name: name })
  assert.equal((await ask()).error, 'not_open_yet')
  await moveTo(course.id, 0)
  const { guest_token: token } = await ask()
  const state = () => live(null, course.id, { p_guest_token: token })
  assert.equal((await state()).gate, 'pending')
  assert.equal((await media('join', { session_id: course.id, guest_token: token, accept_rules: true })).error, 'live_closed')
  const [request] = (await live(coach, course.id)).requests
  assert.equal(request.name, 'Tom')
  await act(coach, course.id, 'admit', { guest_id: request.guest_id })
  assert.equal((await state()).gate, 'open')
  await join(course.id, { guest_token: token })
  assert.equal((await ask('Zoé')).error, 'full')
  await sql('UPDATE group_class_sessions SET capacity = 5 WHERE id = $1', [course.id])
  const other = await ask('Zoé')
  await act(coach, course.id, 'refuse', { guest_id: (await live(coach, course.id)).requests[0].guest_id })
  assert.equal((await live(null, course.id, { p_guest_token: other.guest_token })).gate, 'refused')
  await act(coach, course.id, 'arrivals', { open: false })
  assert.equal((await ask()).error, 'arrivals_closed')
  await act(coach, course.id, 'arrivals', { open: true })
  await call(coach, 'update_group_class', { p_class_id: course.class_id, p_changes: { guest_allowed: false } })
  assert.equal((await ask()).error, 'account_required')
  assert.equal((await bookGuest(course)).error, 'account_required')
  await call(coach, 'update_group_class', { p_class_id: course.class_id, p_changes: { guest_allowed: true, access: 'clients' } })
  assert.equal((await ask()).error, 'account_required')
  // Retiré : le lien ne marche plus.
  const booking = (await live(coach, course.id)).people[0].booking_id
  await act(coach, course.id, 'remove', { booking_id: booking })
  assert.equal((await state()).gate, 'removed')
  // Un cours sur place garde la réservation avec compte.
  const room = await publish(coach)
  assert.equal((await bookGuest(room)).error, 'account_required')
})

test('invité : un compte créé ensuite récupère la séance', async () => {
  const course = await publishLive()
  const { guest_token: token } = await bookGuest(course, 'Nadia')
  await moveTo(course.id, -1.01)
  const { id } = await one('SELECT b.id FROM group_class_bookings b JOIN group_class_guests g ON g.id = b.guest_id WHERE g.token = $1', [token])
  await call(coach, 'set_group_class_attendance', { p_session_id: course.id, p_booking_ids: [id], p_attendance: 'present' })
  const user = await person('Nadia B')
  assert.equal((await call(coach, 'claim_group_class_guest', { p_guest_token: token })).error, 'refused')
  assert.equal((await call(user, 'claim_group_class_guest', { p_guest_token: token })).session_id, course.id)
  assert.equal((await linked(user, course.id)).length, 1)
  assert.equal((await call(await person('Z'), 'claim_group_class_guest', { p_guest_token: token })).error, 'not_found')
})

test('invité : identité effacée 30 jours après, la place comptée reste', async () => {
  const course = await publishLive()
  const { guest_token: token } = await bookGuest(course, 'Nadia')
  const { id } = await one('SELECT id FROM group_class_guests WHERE token = $1', [token])
  await moveTo(course.id, -24 * 31)
  await call(null, 'process_group_class_jobs')
  const row = await one('SELECT first_name, email, token FROM group_class_guests WHERE id = $1', [id])
  assert.deepEqual(row, { first_name: 'Invité', email: null, token: null })
  assert.equal((await sql('SELECT 1 FROM group_class_bookings WHERE guest_id = $1', [id])).length, 1)
})

test('signaler : coach et participant, lu par l’administrateur seul', async () => {
  const course = await publishLive()
  const user = await person('Karim')
  await book(user, course)
  const { guest_token: token } = await bookGuest(course, 'Nadia')
  assert.equal((await act(user, course.id, 'report', { reason: 'behaviour', details: 'Propos déplacés' })).ok, true)
  assert.equal((await act(null, course.id, 'report', { reason: 'image' }, token)).ok, true)
  assert.equal((await act(coach, course.id, 'report', { reason: 'other', booking_id: (await statusOf(user, course.id)).id })).ok, true)
  assert.equal((await act(user, course.id, 'report', { reason: 'nope' })).error, 'invalid_input')
  assert.equal((await act(await person('Z'), course.id, 'report', { reason: 'other' })).error, 'not_found')
  assert.equal((await call(coach, 'admin_group_class_live')).error, 'forbidden')
  const admin = await person('Admin', 'admin')
  const list = (await call(admin, 'admin_group_class_live')).reports.filter((r) => r.starts_at && r.class_title)
  assert.deepEqual(list.slice(0, 3).map((r) => [r.reporter, r.target]).sort(), [['Karim', null], ['Léa', 'Karim'], ['Nadia', null]].sort())
  await call(admin, 'admin_group_class_live', { p_input: { handled_report: list[0].id } })
  assert.ok(!(await call(admin, 'admin_group_class_live')).reports.some((r) => r.id === list[0].id))
  const data = await call(user, 'export_my_group_class_data')
  assert.deepEqual([data.reports.length, data.live_visits.length, data.blocks.length], [1, 0, 0])
})

test('compte supprimé pendant un live : le cours ferme, les invités sont prévenus', async () => {
  const gone = await person('Sami', 'coach')
  await openLive()
  await subscribe(gone)
  const course = await publish(gone, LIVE)
  const { guest_token: token } = await bookGuest(course, 'Nadia')
  await moveTo(course.id, 0)
  await act(gone, course.id, 'start')
  const id = await join(course.id, { guest_token: token })
  await sql('DELETE FROM auth.users WHERE id = $1', [gone])
  const state = await ping(null, course.id, id, {}, token)
  assert.deepEqual([state.gate, state.connection], ['cancelled', 'ended'])
  assert.equal((await sql(`SELECT 1 FROM group_class_notifications n JOIN group_class_guests g ON g.id = n.guest_id WHERE g.token = $1 AND n.kind = 'cancelled'`, [token])).length, 1)
  assert.equal((await one('SELECT live_enabled FROM group_class_sessions WHERE id = $1', [course.id])).live_enabled, false)
})
