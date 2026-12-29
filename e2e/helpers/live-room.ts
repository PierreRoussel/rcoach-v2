import { randomUUID } from 'node:crypto'

import type { Page } from '@playwright/test'

import { createSfu } from '../../functions/_group-class/cloudflare.ts'
import { handleGuest } from '../../functions/_group-class/guest.ts'
import { handleLive } from '../../functions/_group-class/live.ts'
import type { ProgramTemplateSnapshot } from '../../src/lib/coach/program-snapshot'
import type { LiveAction, LivePerson, LiveState, LiveStepState, MediaKind } from '../../src/lib/group-class/live/types'
import { PARIS } from './group-classes'
import { NHOST_GRAPHQL_URL } from './stable'

/**
 * Un live complet sans base ni Cloudflare. Les vraies functions (`handleLive`, `handleGuest`)
 * tournent ici ; seules les règles SQL sont simulées, en plus simple. Les vraies ont leurs propres
 * tests : `scripts/test-group-classes-sql.mjs`.
 */
type Json = Record<string, unknown>
type Who = { user: string | null; guest: string | null }

/** Ce que la base répond. Remplaçable par un vrai Postgres pour un essai local. */
export type LiveBackend = {
  call: (who: Who, name: string, variables: Json) => Promise<unknown>
  media: (op: string, input: Json) => Promise<Json>
  guest: (action: string, input: Json) => Promise<Json>
}

export const COACH = 'coach'
export const LIVE_ID = '00000000-0000-4000-8000-00000000011e'

type Visit = {
  id: string
  person: string
  camera: string | null
  mic: string | null
  media: Partial<Record<MediaKind | 'receive', { session: string; track?: string }>>
}
type Member = {
  booking: string
  name: string
  guest: string | null
  state: 'pending' | 'confirmed' | 'removed'
  rules: boolean
  micOpen: boolean
  blocked: boolean
  hand: string | null
}

export const PROGRAM = {
  sessionMode: 'standard',
  exercises: [
    {
      exerciseId: null,
      exerciseName: 'Pas chassés',
      sets: [
        { durationSeconds: 40, restSeconds: 20 },
        { durationSeconds: 40, restSeconds: 20 },
      ],
    },
    { exerciseId: null, exerciseName: 'Squats', sets: [{ reps: 12, restSeconds: 30 }] },
  ],
} as unknown as ProgramTemplateSnapshot

/** Règles simulées : un coach, des inscrits (`participants`), des invités qui demandent à entrer. */
export function memoryBackend(participants: Record<string, string>): LiveBackend {
  const startsAt = new Date(Date.now() - 60_000)
  const members = new Map<string, Member>()
  const visits = new Map<string, Visit>()
  let closed: Visit['media'][] = []
  const live = { started: null as string | null, ended: null as string | null, step: null as LiveStepState | null, open: true }
  const member = (name: string, guest: string | null, state: Member['state']): Member => ({
    booking: randomUUID(), name, guest, state, rules: false, micOpen: false, blocked: false, hand: null,
  })
  for (const [user, name] of Object.entries(participants)) members.set(user, member(name, null, 'confirmed'))

  const keyOf = ({ user, guest }: Who) => user ?? guest
  const byBooking = (id: unknown) => [...members].find(([, item]) => item.booking === id)
  const visitOf = (key: string | null) => [...visits.values()].find((visit) => visit.person === key)
  function drop(key: string | null) {
    const visit = visitOf(key)
    if (!visit) return
    closed.push(visit.media)
    visits.delete(visit.id)
  }
  function gate(key: string | null): LiveState['gate'] {
    if (live.ended) return 'ended'
    if (key === COACH) return 'open'
    const item = key ? members.get(key) : undefined
    return !item ? 'none' : item.state === 'pending' ? 'pending' : item.state === 'removed' ? 'removed' : 'open'
  }

  function state(who: Who, { p_connection_id, p_report }: Json): LiveState {
    const key = keyOf(who)
    const item = key ? members.get(key) : undefined
    const visit = typeof p_connection_id === 'string' ? visits.get(p_connection_id) : undefined
    if (visit) Object.assign(visit, { camera: null, mic: null }, p_report)
    const coach = visitOf(COACH)
    const role = key === COACH ? 'coach' : !item ? null : item.guest ? 'guest' : 'participant'
    const people: LivePerson[] = [...members]
      .filter(([, person]) => person.state === 'confirmed')
      .map(([id, person]) => ({
        booking_id: person.booking,
        name: person.name,
        guest: person.guest !== null,
        payment_status: null,
        attendance: null,
        attendance_source: null,
        seconds: null,
        mic_open: person.micOpen,
        camera_blocked: person.blocked,
        connection_id: visitOf(id)?.id ?? null,
        camera: visitOf(id)?.camera ?? null,
        mic: visitOf(id)?.mic ?? null,
        hand_at: person.hand,
      }))
    return {
      gate: gate(key),
      role,
      connection: !p_connection_id ? null : visit ? 'ok' : live.ended ? 'ended' : gate(key) === 'removed' ? 'removed' : 'replaced',
      server_now: new Date().toISOString(),
      session: {
        id: LIVE_ID,
        title: 'Cardio chorégraphié',
        coach_name: 'Léa',
        starts_at: startsAt.toISOString(),
        ends_at: new Date(startsAt.getTime() + 45 * 60_000).toISOString(),
        time_zone: PARIS,
        capacity: 20,
        status: 'scheduled',
        cancel_reason: null,
        live: true,
      },
      started_at: live.started,
      ended_at: live.ended,
      step: live.step,
      share_token: 'e2eCours01',
      guest_entry: live.open,
      program: PROGRAM,
      ...(role === 'coach' && {
        arrivals_open: live.open,
        payment_tracked: false,
        people,
        requests: [...members]
          .filter(([, person]) => person.state === 'pending')
          .map(([id, person]) => ({ guest_id: id, name: person.name, asked_at: new Date().toISOString() })),
      }),
      ...(item && {
        me: {
          name: item.name,
          rules_accepted: item.rules,
          mic_open: item.micOpen,
          camera_blocked: item.blocked,
          hand: item.hand !== null,
          seconds: 1500,
          attendance: 'present',
          booking_status: 'confirmed',
          price_label: null,
          payment_tracked: false,
          payment_required: false,
          payment_status: null,
          payment_url: null,
          payment_note: null,
        },
        coach: coach ? { connection_id: coach.id, camera: coach.camera, mic: coach.mic } : null,
      }),
    }
  }

  function act(who: Who, action: LiveAction) {
    const key = keyOf(who)
    const input = (action.input ?? {}) as Json
    const [targetKey, target] = byBooking(input.booking_id) ?? []
    const me = key ? members.get(key) : undefined
    const soon = () => new Date(Date.now() + 3_000).toISOString()
    if (action.action === 'leave') drop(key)
    if (action.action === 'hand' && me) me.hand = input.up ? new Date().toISOString() : null
    if (key !== COACH) return { ok: true }
    switch (action.action) {
      case 'start':
        live.started ??= new Date().toISOString()
        live.step ??= { index: 0, at: soon() }
        break
      case 'end':
        live.ended = new Date().toISOString()
        for (const { person } of [...visits.values()]) drop(person)
        break
      case 'step':
        live.step = { index: Number(input.index), at: soon() }
        break
      case 'pause':
        if (live.step) live.step = { ...live.step, paused_at: input.paused ? new Date().toISOString() : null }
        break
      case 'admit':
        members.get(String(input.guest_id))!.state = 'confirmed'
        break
      case 'refuse':
        members.delete(String(input.guest_id))
        break
      case 'arrivals':
        live.open = Boolean(input.open)
        break
      case 'mic':
        if (target) Object.assign(target, { micOpen: Boolean(input.open), hand: null })
        break
      case 'camera':
        if (target) target.blocked = Boolean(input.blocked)
        break
      case 'remove':
        if (target) target.state = 'removed'
        drop(targetKey ?? null)
        break
    }
    return { ok: true }
  }

  return {
    async call(who, name, variables) {
      if (name === 'group_class_live') return state(who, variables)
      if (name === 'group_class_live_act') {
        return act(who, { action: variables.p_action, input: variables.p_input } as LiveAction)
      }
      throw new Error(`fonction non simulée : ${name}`)
    },
    async media(op, input) {
      if (op === 'cut') {
        const media = closed
        closed = []
        return { media }
      }
      const key = (input.user_id ?? input.guest_token ?? null) as string | null
      if (gate(key) !== 'open') return { error: 'live_closed', gate: gate(key) }
      if (op === 'join') {
        drop(key)
        const item = key ? members.get(key) : undefined
        if (item && input.accept_rules) item.rules = true
        const visit: Visit = { id: randomUUID(), person: key!, camera: null, mic: null, media: {} }
        visits.set(visit.id, visit)
        return { connection_id: visit.id }
      }
      const visit = visits.get(String(input.connection_id))
      if (!visit || visit.person !== key) return { error: 'live_closed' }
      if (op === 'save') {
        visit.media[input.kind as MediaKind | 'receive'] = input.value as { session: string }
        return { ok: true }
      }
      if (op === 'publish') {
        const item = members.get(key!)
        const allowed = key === COACH || (input.kind === 'camera' ? !item?.blocked : item?.micOpen)
        return allowed ? { ok: true } : { error: 'refused' }
      }
      const receive = visit.media.receive?.session ?? null
      if (op === 'check') return { receive }
      const wanted = input.tracks as Array<{ connection_id: string; kind: MediaKind; track: string }>
      return {
        receive,
        tracks: wanted.flatMap((target) => {
          const source = visits.get(target.connection_id)
          const media = source?.media[target.kind]
          // Le coach reçoit tout le monde ; les autres, seulement le coach.
          const allowed = key === COACH || source?.person === COACH
          return allowed && media?.track === target.track ? [{ ...target, session: media.session }] : []
        }),
      }
    },
    async guest(action, input) {
      if (action !== 'request') return { error: 'invalid_input' }
      const token = `invite-${randomUUID()}`
      members.set(token, member(String(input.first_name), token, 'pending'))
      return { status: 'pending', guest_token: token }
    },
  }
}

export type LiveServer = {
  /** Branche une page sur ce live, au nom de `user` (`null` : sans compte). */
  attach: (page: Page, user: string | null) => Promise<void>
  /** Pistes demandées par chacun, telles que reçues par la vraie function. */
  subscriptions: Array<{ user: string | null; tracks: Json[]; accepted: number }>
}

export function liveServer(backend: LiveBackend, sfuFetch: typeof fetch): LiveServer {
  const subscriptions: LiveServer['subscriptions'] = []
  const sfu = createSfu({ appId: 'app', appSecret: 'secret', turnKeyId: null, turnKeyToken: null }, sfuFetch)
  return {
    subscriptions,
    async attach(page, user) {
      await page.route(NHOST_GRAPHQL_URL, async (route) => {
        const body = route.request().postDataJSON() as { query?: string; variables?: Json } | null
        const name = body?.query?.match(/^\s*(?:query|mutation) (\w+)/)?.[1] ?? ''
        if (!name.startsWith('group_class_live')) return route.fallback()
        const variables = body?.variables ?? {}
        const value = await backend.call({ user, guest: (variables.p_guest_token as string | null) ?? null }, name, variables)
        return route.fulfill({ json: { data: { [name]: { value } } } })
      })
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
      await page.route(/\/v1\/group-class-(live|guest)$/, async (route) => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
        const body = route.request().postDataJSON() as Json
        const { status, body: json } = route.request().url().endsWith('guest')
          ? await handleGuest({ allow: async () => true, guest: backend.guest }, body)
          : await handleLive(
              {
                // Pas de serveur STUN : tout reste sur cette machine.
                sfu: { ...sfu, iceServers: async () => [] },
                media: backend.media,
                log: (message, error) => console.error(`[live] ${message}`, error ?? ''),
              },
              user,
              body,
            )
        if (body.action === 'subscribe') {
          subscriptions.push({
            user,
            tracks: body.tracks as Json[],
            accepted: ((json as Json).tracks as unknown[] | undefined)?.length ?? 0,
          })
        }
        return route.fulfill({ status, headers: cors, json })
      })
    },
  }
}
