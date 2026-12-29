/**
 * Cloudflare Realtime SFU : transporte la vidéo, sans salle, ni droits, ni présence.
 * https://developers.cloudflare.com/realtime/static/realtime-api-2024-05-21.yaml
 * Le secret ne quitte jamais le serveur : les appareils n'échangent que des descriptions WebRTC.
 */
const API = 'https://rtc.live.cloudflare.com/v1'

export type SfuConfig = {
  appId: string
  appSecret: string
  turnKeyId: string | null
  turnKeyToken: string | null
}

export type IceServer = { urls: string | string[]; username?: string; credential?: string }

type Description = { type: 'offer' | 'answer'; sdp: string }
type TrackResult = { mid?: string; trackName?: string; sessionId?: string; errorCode?: string; errorDescription?: string }
type TracksResponse = {
  sessionDescription?: Description
  tracks?: TrackResult[]
  errorCode?: string
  errorDescription?: string
}

const DEFAULT_ICE: IceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }]
/** Un cours dure 4 h au plus, avec 30 min de part et d'autre. */
const TURN_TTL_SECONDS = 6 * 3600

export function readSfuConfig(env: NodeJS.ProcessEnv = process.env): SfuConfig | null {
  const appId = env.CLOUDFLARE_REALTIME_APP_ID?.trim()
  const appSecret = env.CLOUDFLARE_REALTIME_APP_SECRET?.trim()
  if (!appId || !appSecret) return null
  return {
    appId,
    appSecret,
    turnKeyId: env.CLOUDFLARE_TURN_KEY_ID?.trim() || null,
    turnKeyToken: env.CLOUDFLARE_TURN_KEY_API_TOKEN?.trim() || null,
  }
}

export class SfuError extends Error {}

export type Sfu = ReturnType<typeof createSfu>

export function createSfu(config: SfuConfig, fetchImpl: typeof fetch = fetch) {
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await fetchImpl(`${API}/apps/${config.appId}/sessions/${path}`, {
      method,
      headers: { Authorization: `Bearer ${config.appSecret}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
    const payload = (await response.json().catch(() => null)) as (T & { errorCode?: string; errorDescription?: string }) | null
    if (!response.ok || !payload || payload.errorCode) {
      throw new SfuError(`SFU ${method} ${response.status} ${payload?.errorCode ?? ''} ${payload?.errorDescription ?? ''}`.trim())
    }
    return payload
  }

  const newSession = async () => (await request<{ sessionId: string }>('POST', 'new')).sessionId

  return {
    /** Une piste envoyée = une session : couper le micro ne touche pas à la caméra. */
    async publish(input: { sdp: string; mid: string; track: string }) {
      const session = await newSession()
      const result = await request<TracksResponse>('POST', `${session}/tracks/new`, {
        sessionDescription: { type: 'offer', sdp: input.sdp },
        tracks: [{ location: 'local', mid: input.mid, trackName: input.track }],
      })
      const failed = result.tracks?.find((item) => item.errorCode)
      if (failed || !result.sessionDescription) {
        throw new SfuError(`SFU publish ${failed?.errorCode ?? 'sans réponse'} ${failed?.errorDescription ?? ''}`)
      }
      return { session, sdp: result.sessionDescription.sdp }
    },

    newSession,

    /** L'offre vient du SFU, l'appareil répond par `renegotiate`. */
    async receive(session: string, tracks: Array<{ session: string; track: string; rid: string | null }>) {
      const result = await request<TracksResponse>('POST', `${session}/tracks/new`, {
        tracks: tracks.map((item) => ({
          location: 'remote',
          sessionId: item.session,
          trackName: item.track,
          ...(item.rid
            ? { simulcast: { preferredRid: item.rid, priorityOrdering: 'none', ridNotAvailable: 'asciibetical' } }
            : {}),
        })),
      })
      return {
        sdp: result.sessionDescription?.sdp ?? null,
        // Une piste arrêtée entre-temps ne prive pas des autres.
        tracks: (result.tracks ?? []).filter((item) => item.mid && !item.errorCode),
      }
    },

    renegotiate: (session: string, sdp: string) =>
      request<unknown>('PUT', `${session}/renegotiate`, { sessionDescription: { type: 'answer', sdp } }),

    setQuality: (session: string, mid: string, rid: string) =>
      request<unknown>('PUT', `${session}/tracks/update`, {
        tracks: [{ mid, simulcast: { preferredRid: rid, priorityOrdering: 'none', ridNotAvailable: 'asciibetical' } }],
      }),

    closeTracks: (session: string, mids: string[]) =>
      request<unknown>('PUT', `${session}/tracks/close`, { tracks: mids.map((mid) => ({ mid })), force: true }),

    /** Accès tombé : plus rien ne passe, même si l'appareil garde sa connexion ouverte. */
    async cut(session: string) {
      const { tracks } = await request<{ tracks?: TrackResult[] }>('GET', session)
      const mids = (tracks ?? []).flatMap((item) => (item.mid ? [item.mid] : []))
      if (mids.length > 0) {
        await request<unknown>('PUT', `${session}/tracks/close`, { tracks: mids.map((mid) => ({ mid })), force: true })
      }
    },

    /** TURN : pour les réseaux fermés. Sans clé, STUN seul. */
    async iceServers(): Promise<IceServer[]> {
      if (!config.turnKeyId || !config.turnKeyToken) return DEFAULT_ICE
      try {
        const response = await fetchImpl(`${API}/turn/keys/${config.turnKeyId}/credentials/generate-ice-servers`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.turnKeyToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ttl: TURN_TTL_SECONDS }),
          signal: AbortSignal.timeout(5_000),
        })
        const payload = (await response.json()) as { iceServers?: IceServer | IceServer[] }
        const servers = [payload.iceServers ?? []].flat()
        return response.ok && servers.length > 0 ? servers : DEFAULT_ICE
      } catch {
        return DEFAULT_ICE
      }
    },
  }
}

type Media = Partial<Record<'camera' | 'mic' | 'receive', { session?: string }>>

/** Ferme les sessions des personnes sorties. Une session déjà expirée n'est pas une erreur. */
export async function cutMedia(sfu: Sfu, media: Media[], log: (message: string, error?: unknown) => void) {
  const sessions = media.flatMap((item) => Object.values(item).flatMap((entry) => (entry?.session ? [entry.session] : [])))
  await Promise.all(
    sessions.map((session) => sfu.cut(session).catch((error: unknown) => log('coupure vidéo', error))),
  )
}
