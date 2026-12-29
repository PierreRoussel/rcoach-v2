import type { NhostClient } from '@nhost/nhost-js'

import { callGroupClass } from '@/lib/group-class/api'
import { GroupClassError } from '@/lib/group-class/errors'
import type { LiveAction, LiveAdmin, LiveState, MediaKind, Quality } from '@/lib/group-class/live/types'
import { NhostFunctionError, postNhostFunction } from '@/lib/nhost/function-request'

export type LiveReport = Partial<Record<MediaKind, string | null>>

export const liveApi = {
  state: (
    nhost: NhostClient,
    input: { sessionId: string; guestToken: string | null; connectionId: string | null; report: LiveReport },
  ) =>
    callGroupClass<LiveState>(nhost, 'live', {
      p_session_id: input.sessionId,
      p_guest_token: input.guestToken,
      p_connection_id: input.connectionId,
      p_report: input.report,
    }),
  act: (nhost: NhostClient, input: { sessionId: string; guestToken: string | null } & LiveAction) =>
    callGroupClass<{ ok: true }>(nhost, 'liveAct', {
      p_session_id: input.sessionId,
      p_action: input.action,
      p_input: input.input ?? {},
      p_guest_token: input.guestToken,
    }),
  claimGuest: (nhost: NhostClient, guestToken: string) =>
    callGroupClass<{ session_id: string }>(nhost, 'claimGuest', { p_guest_token: guestToken }),
  admin: (nhost: NhostClient, input: { enabled?: boolean; handled_report?: string } = {}) =>
    callGroupClass<LiveAdmin>(nhost, 'liveAdmin', { p_input: input }),
}

/** Les functions renvoient `{ error, gate? }` : même vocabulaire que les fonctions SQL. */
async function post<T>(nhost: NhostClient, name: string, body: Record<string, unknown>): Promise<T> {
  let value: unknown
  try {
    const session = await nhost.refreshSession(60).catch(() => null)
    value = await postNhostFunction<T>(session?.accessToken ?? null, name, body)
  } catch (error) {
    if (error instanceof NhostFunctionError) {
      const code = (error.payload as { error?: unknown } | null)?.error
      if (typeof code === 'string') throw new GroupClassError(code)
      if (error.status === 404) throw new GroupClassError('not_deployed')
    }
    throw error
  }
  if (value && typeof value === 'object' && 'error' in value && typeof value.error === 'string') {
    throw new GroupClassError(value.error)
  }
  return value as T
}

export type VideoCalls = ReturnType<typeof videoCalls>
export type RemoteTarget = { connection_id: string; kind: MediaKind; track: string; rid?: Quality }

/** Échanges avec la fonction vidéo, pour une connexion donnée. */
export function videoCalls(
  nhost: NhostClient,
  who: { sessionId: string; guestToken: string | null; connectionId: string },
) {
  const call = <T>(action: string, input: Record<string, unknown>) =>
    post<T>(nhost, 'group-class-live', {
      action,
      session_id: who.sessionId,
      guest_token: who.guestToken,
      connection_id: who.connectionId,
      ...input,
    })
  return {
    publish: (kind: MediaKind, sdp: string, mid: string) =>
      call<{ sdp: string; track: string }>('publish', { kind, sdp, mid }),
    subscribe: (tracks: RemoteTarget[], fresh: boolean) =>
      call<{ sdp: string | null; tracks: Array<{ mid: string; track: string }> }>('subscribe', { tracks, fresh }),
    renegotiate: (sdp: string) => call<unknown>('renegotiate', { sdp }),
    unsubscribe: (mids: string[]) => call<unknown>('unsubscribe', { mids }),
    quality: (mid: string, rid: Quality) => call<unknown>('quality', { mid, rid }),
  }
}

export const joinLive = (
  nhost: NhostClient,
  input: { sessionId: string; guestToken: string | null; acceptRules: boolean },
) =>
  post<{ connection_id: string; ice_servers: RTCIceServer[] }>(nhost, 'group-class-live', {
    action: 'join',
    session_id: input.sessionId,
    guest_token: input.guestToken,
    accept_rules: input.acceptRules,
  })

/** Retrait, fin, annulation : la base a fermé l'accès, le serveur coupe les flux restants. */
export const sweepLive = (nhost: NhostClient, sessionId: string) =>
  post<unknown>(nhost, 'group-class-live', { action: 'sweep', session_id: sessionId }).catch(() => undefined)

export type GuestResult = { status: 'confirmed' | 'pending' | 'already'; guest_token?: string }

export const guestApi = {
  book: (
    nhost: NhostClient,
    input: { sessionId: string; shareToken: string; firstName: string; email: string },
  ) =>
    post<GuestResult>(nhost, 'group-class-guest', {
      action: 'book',
      session_id: input.sessionId,
      share_token: input.shareToken,
      first_name: input.firstName,
      email: input.email,
    }),
  request: (nhost: NhostClient, input: { sessionId: string; firstName: string }) =>
    post<GuestResult>(nhost, 'group-class-guest', {
      action: 'request',
      session_id: input.sessionId,
      first_name: input.firstName,
    }),
  cancel: (nhost: NhostClient, guestToken: string) =>
    post<{ late: boolean }>(nhost, 'group-class-guest', { action: 'cancel', guest_token: guestToken }),
}
