import type { BrowserContext, Page } from '@playwright/test'

/**
 * Prestataire vidéo simulé : l'API HTTP de Cloudflare Realtime, servie par de vraies connexions
 * WebRTC dans une page à part. L'image d'une personne arrive donc réellement chez une autre, avec
 * les vrais échanges d'offres et de réponses, sans réseau extérieur ni compte.
 */
type TrackInput = { location?: string; mid?: string; trackName?: string; sessionId?: string }

/** Tourne dans la page : rien de ce fichier n'y est visible. */
function installSfu() {
  type Session = { pc: RTCPeerConnection; published: Map<string, MediaStreamTrack>; sent: Map<string, RTCRtpTransceiver> }
  const sessions = new Map<string, Session>()
  const get = (id: string) => {
    const session = sessions.get(id)
    if (!session) throw new Error(`session inconnue : ${id}`)
    return session
  }
  const gathered = (pc: RTCPeerConnection) =>
    pc.iceGatheringState === 'complete'
      ? Promise.resolve()
      : new Promise<void>((resolve) => {
          pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && resolve())
        })
  Object.assign(window, {
    sfu: {
      create(id: string) {
        sessions.set(id, { pc: new RTCPeerConnection(), published: new Map(), sent: new Map() })
      },
      async publish(id: string, sdp: string, tracks: Array<{ mid: string; trackName: string }>) {
        const { pc, published } = get(id)
        await pc.setRemoteDescription({ type: 'offer', sdp })
        for (const { mid, trackName } of tracks) {
          const transceiver = pc.getTransceivers().find((item) => item.mid === mid)
          if (transceiver) published.set(trackName, transceiver.receiver.track)
        }
        await pc.setLocalDescription(await pc.createAnswer())
        await gathered(pc)
        return pc.localDescription!.sdp
      },
      async receive(id: string, tracks: Array<{ sessionId: string; trackName: string }>) {
        const { pc, sent } = get(id)
        const added = tracks.map(({ sessionId, trackName }) => {
          const source = sessions.get(sessionId)?.published.get(trackName)
          return { trackName, transceiver: source ? pc.addTransceiver(source, { direction: 'sendonly' }) : null }
        })
        await pc.setLocalDescription(await pc.createOffer())
        await gathered(pc)
        return {
          sdp: pc.localDescription!.sdp,
          tracks: added.map(({ trackName, transceiver }) => {
            if (!transceiver?.mid) return { trackName, errorCode: 'not_found_track_error' }
            sent.set(transceiver.mid, transceiver)
            return { trackName, mid: transceiver.mid }
          }),
        }
      },
      answer: (id: string, sdp: string) => get(id).pc.setRemoteDescription({ type: 'answer', sdp }),
      async close(id: string, mids: string[]) {
        const session = get(id)
        for (const mid of mids) {
          await session.sent.get(mid)?.sender.replaceTrack(null)
          session.sent.delete(mid)
        }
        // Session d'envoi : plus aucune piste, la source s'arrête pour tout le monde.
        if (session.published.size > 0) session.pc.close()
      },
      mids(id: string) {
        const session = get(id)
        const published = session.published.size > 0 ? session.pc.getTransceivers().map((item) => item.mid) : []
        return [...published, ...session.sent.keys()].filter((mid) => mid !== null)
      },
    },
  })
}

type SfuPage = {
  sfu: {
    create(id: string): void
    publish(id: string, sdp: string, tracks: Array<{ mid: string; trackName: string }>): Promise<string>
    receive(
      id: string,
      tracks: Array<{ sessionId: string; trackName: string }>,
    ): Promise<{ sdp: string; tracks: TrackInput[] }>
    answer(id: string, sdp: string): Promise<void>
    close(id: string, mids: string[]): Promise<void>
    mids(id: string): string[]
  }
}

/** `fetch` à donner à `createSfu` : même contrat HTTP que Cloudflare. */
export async function startFakeSfu(context: BrowserContext): Promise<{ fetch: typeof fetch; page: Page }> {
  const page = await context.newPage()
  await page.evaluate(installSfu)
  let count = 0

  async function handle(path: string, body: Record<string, unknown>): Promise<unknown> {
    const run = <T, A>(work: (input: A) => T | Promise<T>, input: A) => page.evaluate(work as (input: unknown) => T, input)
    if (path === 'new') {
      const id = `sfu-${++count}`
      await run((sessionId: string) => (window as unknown as SfuPage).sfu.create(sessionId), id)
      return { sessionId: id }
    }
    const [id, ...rest] = path.split('/')
    const action = rest.join('/')
    const sdp = (body.sessionDescription as { sdp?: string } | undefined)?.sdp
    const tracks = (body.tracks ?? []) as TrackInput[]
    if (action === '') {
      const mids = await run((sessionId: string) => (window as unknown as SfuPage).sfu.mids(sessionId), id)
      return { tracks: mids.map((mid) => ({ mid })) }
    }
    if (action === 'tracks/new' && sdp) {
      const answer = await run(
        (input: { id: string; sdp: string; tracks: Array<{ mid: string; trackName: string }> }) =>
          (window as unknown as SfuPage).sfu.publish(input.id, input.sdp, input.tracks),
        { id, sdp, tracks: tracks as Array<{ mid: string; trackName: string }> },
      )
      return { sessionDescription: { type: 'answer', sdp: answer }, tracks }
    }
    if (action === 'tracks/new') {
      const offer = await run(
        (input: { id: string; tracks: Array<{ sessionId: string; trackName: string }> }) =>
          (window as unknown as SfuPage).sfu.receive(input.id, input.tracks),
        { id, tracks: tracks as Array<{ sessionId: string; trackName: string }> },
      )
      return { sessionDescription: { type: 'offer', sdp: offer.sdp }, tracks: offer.tracks }
    }
    if (action === 'renegotiate' && sdp) {
      await run((input: { id: string; sdp: string }) => (window as unknown as SfuPage).sfu.answer(input.id, input.sdp), {
        id,
        sdp,
      })
    }
    if (action === 'tracks/close') {
      await run((input: { id: string; mids: string[] }) => (window as unknown as SfuPage).sfu.close(input.id, input.mids), {
        id,
        mids: tracks.flatMap((track) => (track.mid ? [track.mid] : [])),
      })
    }
    return {}
  }

  const fakeFetch: typeof fetch = async (input, init) => {
    const path = String(input).split('/sessions/')[1]
    try {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {}
      return Response.json(await handle(path, body))
    } catch (error) {
      return Response.json({ errorCode: 'fake_error', errorDescription: String(error) }, { status: 500 })
    }
  }
  return { fetch: fakeFetch, page }
}
