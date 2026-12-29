/**
 * Vidéo d'un live. Le droit est demandé à la base à chaque appel : le prestataire ne connaît ni
 * coach, ni participant. Dépendances injectées : testable sans réseau ni compte Cloudflare.
 */
import { randomUUID } from 'node:crypto'

import { cutMedia, SfuError, type Sfu } from './cloudflare.ts'
import type { SqlValue } from './sql.ts'

export type LiveDeps = {
  sfu: Sfu | null
  media: (op: string, input: Record<string, unknown>) => Promise<SqlValue>
  log: (message: string, error?: unknown) => void
}
export type LiveReply = { status: number; body: Record<string, unknown> }

type Body = Record<string, unknown>
type Target = { connection_id: string; kind: string; track: string; session: string }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const MAX_SDP = 100_000
/** Au-delà, l'écran coach pagine : 12 vignettes et leurs micros. */
const MAX_TRACKS = 40

const text = (value: unknown, max: number) =>
  typeof value === 'string' && value.length > 0 && value.length <= max ? value : null
const reply = (status: number, body: Record<string, unknown>): LiveReply => ({ status, body })
const invalid = reply(400, { error: 'invalid_input' })

export async function handleLive(deps: LiveDeps, userId: string | null, body: Body): Promise<LiveReply> {
  const { sfu, media, log } = deps
  if (!sfu) return reply(503, { error: 'live_unavailable' })
  const sessionId = text(body.session_id, 36)
  if (!sessionId || !UUID.test(sessionId)) return invalid
  const action = body.action

  const sweep = async () => {
    const { media: closed } = await media('cut', { session_id: sessionId })
    await cutMedia(sfu, (closed ?? []) as Parameters<typeof cutMedia>[1], log)
  }
  // Retirer, terminer, annuler : la base a déjà fermé l'accès, il reste à couper les flux.
  if (action === 'sweep') {
    await sweep()
    return reply(200, { ok: true })
  }

  const who = {
    session_id: sessionId,
    user_id: userId,
    guest_token: text(body.guest_token, 100),
    connection_id: text(body.connection_id, 36),
  }
  const refused = (value: SqlValue) => reply(value.error === 'invalid_input' ? 400 : 403, value)

  try {
    if (action === 'join') {
      const joined = await media('join', { ...who, accept_rules: body.accept_rules === true })
      if (joined.error) return refused(joined)
      // L'autre appareil de la même personne vient d'être remplacé.
      const [iceServers] = await Promise.all([sfu.iceServers(), sweep()])
      return reply(200, { ...joined, ice_servers: iceServers })
    }

    if (action === 'publish') {
      const kind = body.kind
      const sdp = text(body.sdp, MAX_SDP)
      const mid = text(body.mid, 16)
      if ((kind !== 'camera' && kind !== 'mic') || !sdp || !mid) return invalid
      const allowed = await media('publish', { ...who, kind })
      if (allowed.error) return refused(allowed)
      const track = `${kind}-${randomUUID()}`
      const published = await sfu.publish({ sdp, mid, track })
      const saved = await media('save', { ...who, kind, value: { session: published.session, track } })
      if (saved.error) return refused(saved)
      return reply(200, { sdp: published.sdp, track })
    }

    if (action === 'subscribe') {
      const wanted = Array.isArray(body.tracks) ? (body.tracks as Body[]) : []
      if (wanted.length === 0 || wanted.length > MAX_TRACKS) return invalid
      const rids = new Map(
        wanted.map((item) => [item.track, item.rid === 'h' || item.rid === 'l' ? item.rid : null] as const),
      )
      const allowed = await media('targets', {
        ...who,
        tracks: wanted.map(({ connection_id, kind, track }) => ({ connection_id, kind, track })),
      })
      if (allowed.error) return refused(allowed)
      const targets = allowed.tracks as Target[]
      if (targets.length === 0) return reply(200, { tracks: [], sdp: null })
      let receive = body.fresh === true ? null : (allowed.receive as string | null)
      if (!receive) {
        receive = await sfu.newSession()
        const saved = await media('save', { ...who, kind: 'receive', value: { session: receive } })
        if (saved.error) return refused(saved)
      }
      const result = await sfu.receive(
        receive,
        targets.map((item) => ({ session: item.session, track: item.track, rid: rids.get(item.track) ?? null })),
      )
      return reply(200, {
        sdp: result.sdp,
        tracks: result.tracks.flatMap(({ mid, trackName }) => {
          const target = targets.find((item) => item.track === trackName)
          return target ? [{ mid, track: target.track, kind: target.kind, connection_id: target.connection_id }] : []
        }),
      })
    }

    // Suite d'une réception en cours : la session du prestataire est relue en base, jamais reçue.
    const own = await media('check', who)
    if (own.error) return refused(own)
    const receive = own.receive as string | null
    if (!receive) return invalid
    if (action === 'renegotiate') {
      const sdp = text(body.sdp, MAX_SDP)
      if (!sdp) return invalid
      await sfu.renegotiate(receive, sdp)
    } else if (action === 'unsubscribe') {
      const mids = Array.isArray(body.mids) ? body.mids.flatMap((mid) => text(mid, 16) ?? []) : []
      if (mids.length === 0 || mids.length > MAX_TRACKS) return invalid
      await sfu.closeTracks(receive, mids)
    } else if (action === 'quality') {
      const mid = text(body.mid, 16)
      if (!mid || (body.rid !== 'h' && body.rid !== 'l')) return invalid
      await sfu.setQuality(receive, mid, body.rid)
    } else {
      return invalid
    }
    return reply(200, { ok: true })
  } catch (error) {
    log(`action ${String(action)}`, error)
    return error instanceof SfuError || (error instanceof Error && error.name === 'TimeoutError')
      ? reply(502, { error: 'video_failed' })
      : reply(500, { error: 'live_failed' })
  }
}
