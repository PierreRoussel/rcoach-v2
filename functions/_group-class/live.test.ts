import { describe, expect, it, vi } from 'vitest'

import { createSfu, readSfuConfig } from './cloudflare'
import { handleGuest } from './guest'
import { handleLive, type LiveDeps } from './live'

const SESSION = '00000000-0000-4000-8000-00000000011e'
const CONFIG = { appId: 'app', appSecret: 'secret', turnKeyId: 'turn', turnKeyToken: 'jeton' }

type Request = { method: string; path: string; body: Record<string, unknown>; authorization: string }

/** Prestataire simulé : garde les requêtes, répond ce que prévoit `answer`. */
function provider(answer: (request: Request) => unknown = () => ({})) {
  const requests: Request[] = []
  const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
    const request: Request = {
      method: String(init.method),
      path: String(url).replace('https://rtc.live.cloudflare.com/v1', ''),
      body: init.body ? JSON.parse(String(init.body)) : {},
      authorization: (init.headers as Record<string, string>).Authorization,
    }
    requests.push(request)
    const value = answer(request)
    return value instanceof Response ? value : Response.json(value)
  })
  return { requests, sfu: createSfu(CONFIG, fetchImpl as unknown as typeof fetch) }
}

/** Règles SQL simulées, une réponse par opération. */
const deps = (sfu: LiveDeps['sfu'], answers: Record<string, unknown>) => {
  const media = vi.fn(async (op: string) => (answers[op] ?? { media: [] }) as Record<string, unknown>)
  return { sfu, media, log: vi.fn() }
}
const body = (action: string, extra = {}) => ({ action, session_id: SESSION, connection_id: 'c1', ...extra })

describe('identifiants vidéo', () => {
  it('sans application Cloudflare, le live reste indisponible', async () => {
    expect(readSfuConfig({})).toBeNull()
    expect(readSfuConfig({ CLOUDFLARE_REALTIME_APP_ID: 'a', CLOUDFLARE_REALTIME_APP_SECRET: ' ' })).toBeNull()
    const answer = await handleLive(deps(null, {}), null, body('join'))
    expect(answer).toEqual({ status: 503, body: { error: 'live_unavailable' } })
  })
})

describe('entrer', () => {
  it('refuse avant de contacter le prestataire', async () => {
    const { sfu, requests } = provider()
    const answer = await handleLive(deps(sfu, { join: { error: 'live_closed', gate: 'payment' } }), 'u1', body('join'))
    expect(answer).toEqual({ status: 403, body: { error: 'live_closed', gate: 'payment' } })
    expect(requests).toEqual([])
  })

  it('donne les relais réseau et coupe l’appareil remplacé', async () => {
    const { sfu, requests } = provider(({ path, method }) =>
      path.startsWith('/turn')
        ? { iceServers: { urls: ['turn:relais'], username: 'u', credential: 'c' } }
        : method === 'GET'
          ? { tracks: [{ mid: '0' }] }
          : {},
    )
    const rules = deps(sfu, { join: { connection_id: 'c2' }, cut: { media: [{ receive: { session: 'ancienne' } }] } })
    const answer = await handleLive(rules, 'u1', body('join', { accept_rules: true }))
    expect(answer.body).toEqual({
      connection_id: 'c2',
      ice_servers: [{ urls: ['turn:relais'], username: 'u', credential: 'c' }],
    })
    expect(requests.find((item) => item.path.startsWith('/turn'))?.authorization).toBe('Bearer jeton')
    expect(requests.at(-1)).toMatchObject({
      path: '/apps/app/sessions/ancienne/tracks/close',
      body: { tracks: [{ mid: '0' }], force: true },
    })
  })

  it('reste possible sans relais TURN', async () => {
    const { sfu } = provider(() => new Response('non', { status: 500 }))
    const answer = await handleLive(deps(sfu, { join: { connection_id: 'c2' } }), 'u1', body('join'))
    expect(answer.body.ice_servers).toEqual([{ urls: 'stun:stun.cloudflare.com:3478' }])
  })
})

describe('envoyer', () => {
  const answer = ({ path }: Request) =>
    path.endsWith('/new') && !path.includes('tracks')
      ? { sessionId: 'envoi' }
      : { sessionDescription: { type: 'answer', sdp: 'réponse' }, tracks: [{ mid: '0' }] }

  it('mémorise la piste sous un nom choisi par le serveur', async () => {
    const { sfu, requests } = provider(answer)
    const rules = deps(sfu, { publish: { ok: true }, save: { ok: true } })
    const result = await handleLive(rules, 'u1', body('publish', { kind: 'camera', sdp: 'offre', mid: '0', track: 'pirate' }))
    expect(result.body.sdp).toBe('réponse')
    expect(result.body.track).toMatch(/^camera-[0-9a-f-]{36}$/)
    expect(requests[1].body.tracks).toEqual([{ location: 'local', mid: '0', trackName: result.body.track }])
    expect(rules.media).toHaveBeenLastCalledWith(
      'save',
      expect.objectContaining({ kind: 'camera', value: { session: 'envoi', track: result.body.track } }),
    )
  })

  it('un micro non ouvert par le coach ne part pas', async () => {
    const { sfu, requests } = provider(answer)
    const result = await handleLive(
      deps(sfu, { publish: { error: 'not_allowed' } }),
      null,
      body('publish', { kind: 'mic', sdp: 'offre', mid: '0', guest_token: 'invite' }),
    )
    expect(result.status).toBe(403)
    expect(requests).toEqual([])
  })
})

describe('recevoir', () => {
  const camera = (who: string) => ({ connection_id: who, kind: 'camera', track: `camera-${who}`, rid: 'h' })

  it('ne demande au prestataire que les pistes autorisées par la base', async () => {
    const { sfu, requests } = provider(({ body: sent }) => ({
      sessionDescription: { type: 'offer', sdp: 'offre' },
      tracks: (sent.tracks as Array<{ trackName: string }>).map(({ trackName }, index) => ({ trackName, mid: String(index) })),
    }))
    const rules = deps(sfu, {
      targets: { receive: 'reception', tracks: [{ ...camera('coach'), session: 'session-coach' }] },
    })
    const result = await handleLive(rules, 'u1', body('subscribe', { tracks: [camera('coach'), camera('voisin')] }))
    expect(requests).toHaveLength(1)
    expect(requests[0].body.tracks).toEqual([
      expect.objectContaining({ location: 'remote', sessionId: 'session-coach', trackName: 'camera-coach' }),
    ])
    expect(JSON.stringify(requests)).not.toContain('voisin')
    expect(result.body.tracks).toEqual([{ mid: '0', track: 'camera-coach', kind: 'camera', connection_id: 'coach' }])
  })

  it('aucune piste autorisée : aucun appel', async () => {
    const { sfu, requests } = provider()
    const result = await handleLive(
      deps(sfu, { targets: { receive: 'reception', tracks: [] } }),
      'u1',
      body('subscribe', { tracks: [camera('voisin')] }),
    )
    expect(result.body).toEqual({ tracks: [], sdp: null })
    expect(requests).toEqual([])
  })

  it('ignore une session de réception envoyée par l’appareil', async () => {
    const { sfu, requests } = provider()
    await handleLive(deps(sfu, { check: { receive: 'la-mienne' } }), 'u1', body('renegotiate', { sdp: 'réponse', receive: 'une-autre' }))
    expect(requests[0].path).toBe('/apps/app/sessions/la-mienne/renegotiate')
  })
})

describe('erreurs', () => {
  it('une panne du prestataire se distingue d’une erreur interne, sans fuite', async () => {
    const { sfu } = provider(() => Response.json({ errorCode: 'x', errorDescription: 'détail privé' }, { status: 500 }))
    const rules = deps(sfu, { check: { receive: 'r' } })
    const result = await handleLive(rules, 'u1', body('unsubscribe', { mids: ['1'] }))
    expect(result).toEqual({ status: 502, body: { error: 'video_failed' } })
    expect(rules.log).toHaveBeenCalled()
  })

  it.each([
    ['séance', { session_id: 'x' }],
    ['action', { action: 'autre' }],
    ['pistes', { action: 'subscribe', tracks: Array.from({ length: 41 }, () => ({})) }],
    ['description', { action: 'publish', kind: 'camera', mid: '0', sdp: 'x'.repeat(100_001) }],
  ])('refuse une demande mal formée : %s', async (_, extra) => {
    const { sfu, requests } = provider()
    const result = await handleLive(deps(sfu, { check: { receive: 'r' } }), 'u1', { ...body('join'), ...extra })
    expect(result.status).toBe(400)
    expect(requests).toEqual([])
  })
})

describe('invité', () => {
  const guest = vi.fn(async () => ({ status: 'confirmed', guest_token: 'jeton' }))

  it('passe les champs utiles, bornés', async () => {
    const result = await handleGuest(
      { allow: async () => true, guest },
      { action: 'book', session_id: SESSION, share_token: 't', first_name: 'x'.repeat(200), email: 'marc@example.com', admin: true },
    )
    expect(result.status).toBe(200)
    expect(guest).toHaveBeenCalledWith('book', {
      session_id: SESSION, share_token: 't', first_name: 'x'.repeat(80), email: 'marc@example.com', guest_token: null,
    })
  })

  it('s’arrête quand une adresse insiste, et refuse une action inconnue', async () => {
    guest.mockClear()
    const input = { action: 'request', session_id: SESSION, first_name: 'Marc' }
    expect((await handleGuest({ allow: async () => false, guest }, input)).status).toBe(429)
    expect((await handleGuest({ allow: async () => true, guest }, { ...input, action: 'toString' })).status).toBe(400)
    expect((await handleGuest({ allow: async () => true, guest }, { ...input, session_id: '1' })).status).toBe(400)
    expect(guest).not.toHaveBeenCalled()
  })
})
