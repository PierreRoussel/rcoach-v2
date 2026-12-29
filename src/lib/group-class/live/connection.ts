import type { LiveReport, RemoteTarget, VideoCalls } from '@/lib/group-class/live/api'
import { encodingsFor } from '@/lib/group-class/live/media'
import type { MediaKind, Quality } from '@/lib/group-class/live/types'

/**
 * Vidéo d'un appareil. Chaque piste envoyée a sa propre liaison, ouverte quand on allume et fermée
 * quand on coupe : le prestataire oublie une piste muette au bout de 30 s. Toutes les pistes reçues
 * partagent une liaison, dont les changements passent l'un après l'autre.
 */

export type Network = 'good' | 'weak'
export type LiveView = {
  /** Pistes reçues, par nom. */
  remote: ReadonlyMap<string, MediaStreamTrack>
  /** Pistes vraiment en ligne. */
  sending: LiveReport
  network: Network
}

type Sender = {
  source: MediaStreamTrack
  pc: RTCPeerConnection | null
  track: string | null
  attempt: number
  timer: number | null
  closed: boolean
}
type Received = { mid: string; rid: Quality | undefined; media: MediaStreamTrack }

const RETRY_MS = [500, 1_500, 4_000, 8_000]
/** Une micro-coupure se répare seule : on ne recommence qu'après ce délai. */
const DISCONNECTED_MS = 5_000
const STATS_MS = 3_000
/** Part de paquets perdus au-delà de laquelle l'image saccade. */
const WEAK_LOSS = 0.08

const retryDelay = (attempt: number) => RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)]

export class LiveConnectionManager {
  private readonly calls: VideoCalls
  private readonly iceServers: RTCIceServer[]
  private readonly coach: boolean
  private readonly onChange: (view: LiveView) => void

  private readonly senders = new Map<MediaKind, Sender>()
  private wanted: RemoteTarget[] = []
  private readonly received = new Map<string, Received>()
  private receiver: RTCPeerConnection | null = null
  private syncing = false
  private failures = 0
  private retryTimer: number | null = null
  private readonly statsTimer: number
  private lastStats = { lost: 0, packets: 0 }
  private weakRounds = 0
  private network: Network = 'good'
  private closed = false

  constructor(input: {
    calls: VideoCalls
    iceServers: RTCIceServer[]
    coach: boolean
    onChange: (view: LiveView) => void
  }) {
    this.calls = input.calls
    this.iceServers = input.iceServers
    this.coach = input.coach
    this.onChange = input.onChange
    this.statsTimer = window.setInterval(() => void this.measure(), STATS_MS)
  }

  /** Noms des pistes en ligne, envoyés à la base avec chaque nouvelle. */
  report(): LiveReport {
    const live = (kind: MediaKind) => {
      const sender = this.senders.get(kind)
      return sender?.pc?.connectionState === 'connected' ? sender.track : null
    }
    return { camera: live('camera'), mic: live('mic') }
  }

  // Envoi ---------------------------------------------------------------------

  send(kind: MediaKind, source: MediaStreamTrack) {
    const current = this.senders.get(kind)
    if (current) {
      // Autre caméra, autre micro : la liaison reste, ceux qui regardent ne voient pas de coupure.
      current.source = source
      const rtp = current.pc?.getSenders()[0]
      if (rtp) void rtp.replaceTrack(source).catch(() => this.restart(kind, current))
      return
    }
    const sender: Sender = { source, pc: null, track: null, attempt: 0, timer: null, closed: false }
    this.senders.set(kind, sender)
    void this.publish(kind, sender)
  }

  stop(kind: MediaKind) {
    const sender = this.senders.get(kind)
    if (!sender) return
    sender.closed = true
    if (sender.timer !== null) window.clearTimeout(sender.timer)
    sender.pc?.close()
    this.senders.delete(kind)
    this.emit()
  }

  private async publish(kind: MediaKind, sender: Sender) {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers, bundlePolicy: 'max-bundle' })
    sender.pc = pc
    sender.track = null
    this.watch(pc, () => sender.pc === pc && !sender.closed, () => this.restart(kind, sender), () => {
      sender.attempt = 0
      this.emit()
    })
    try {
      const transceiver = pc.addTransceiver(sender.source, {
        direction: 'sendonly',
        sendEncodings: encodingsFor(kind, this.coach),
      })
      await pc.setLocalDescription(await pc.createOffer())
      const answer = await this.calls.publish(kind, pc.localDescription!.sdp, transceiver.mid!)
      if (sender.closed || sender.pc !== pc) return
      sender.track = answer.track
      await pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp })
      // Changée pendant l'échange.
      if (transceiver.sender.track !== sender.source) await transceiver.sender.replaceTrack(sender.source)
      this.emit()
    } catch {
      if (!sender.closed && sender.pc === pc) this.restart(kind, sender)
    }
  }

  private restart(kind: MediaKind, sender: Sender) {
    if (sender.closed || this.closed || sender.timer !== null) return
    sender.pc?.close()
    sender.pc = null
    sender.track = null
    this.emit()
    sender.timer = window.setTimeout(() => {
      sender.timer = null
      if (!sender.closed) void this.publish(kind, sender)
    }, retryDelay(sender.attempt++))
  }

  // Réception -----------------------------------------------------------------

  receive(targets: RemoteTarget[]) {
    this.wanted = targets
    void this.sync()
  }

  /** Amène la réception à ce qui est demandé, un changement à la fois. */
  private async sync() {
    if (this.syncing || this.closed || this.retryTimer !== null) return
    this.syncing = true
    try {
      while (!this.closed && (await this.step())) this.failures = 0
    } catch {
      this.dropReceiver()
      this.retry()
    } finally {
      this.syncing = false
    }
  }

  private retry() {
    if (this.closed || this.retryTimer !== null) return
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null
      void this.sync()
    }, retryDelay(this.failures++))
  }

  /** Un seul changement. `false` : il ne reste rien à faire. */
  private async step(): Promise<boolean> {
    const wanted = new Map(this.wanted.map((target) => [target.track, target]))
    const gone = [...this.received].filter(([track]) => !wanted.has(track))
    if (gone.length > 0) {
      for (const [track] of gone) this.received.delete(track)
      this.emit()
      await this.calls.unsubscribe(gone.map(([, item]) => item.mid))
      return true
    }

    const missing = this.wanted.filter((target) => !this.received.has(target.track))
    if (missing.length > 0) {
      const fresh = this.receiver === null
      const pc = this.receiver ?? this.openReceiver()
      const answer = await this.calls.subscribe(missing, fresh)
      if (this.receiver !== pc) return true
      if (answer.sdp) {
        await pc.setRemoteDescription({ type: 'offer', sdp: answer.sdp })
        await pc.setLocalDescription(await pc.createAnswer())
        await this.calls.renegotiate(pc.localDescription!.sdp)
      }
      if (this.receiver !== pc) return true
      for (const { mid, track } of answer.tracks) {
        const media = pc.getTransceivers().find((item) => item.mid === mid)?.receiver.track
        if (media) this.received.set(track, { mid, rid: wanted.get(track)?.rid, media })
      }
      this.emit()
      // Piste arrêtée entre-temps, ou pas encore prête : on y revient un peu plus tard.
      if (missing.some((target) => !this.received.has(target.track))) {
        this.retry()
        return false
      }
      return true
    }

    for (const [track, item] of this.received) {
      const rid = wanted.get(track)?.rid
      if (rid && rid !== item.rid) {
        item.rid = rid
        await this.calls.quality(item.mid, rid)
        return true
      }
    }
    return false
  }

  private openReceiver(): RTCPeerConnection {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers, bundlePolicy: 'max-bundle' })
    this.receiver = pc
    this.lastStats = { lost: 0, packets: 0 }
    this.watch(pc, () => this.receiver === pc, () => {
      this.dropReceiver()
      this.retry()
    })
    return pc
  }

  private dropReceiver() {
    this.receiver?.close()
    this.receiver = null
    this.received.clear()
    this.emit()
  }

  // Commun --------------------------------------------------------------------

  /** Liaison tombée, ou coupée trop longtemps. */
  private watch(pc: RTCPeerConnection, current: () => boolean, lost: () => void, connected?: () => void) {
    let timer: number | null = null
    pc.addEventListener('connectionstatechange', () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = null
      if (!current()) return
      if (pc.connectionState === 'connected') connected?.()
      else if (pc.connectionState === 'failed') lost()
      else if (pc.connectionState === 'disconnected') {
        timer = window.setTimeout(() => {
          if (current() && pc.connectionState !== 'connected') lost()
        }, DISCONNECTED_MS)
      }
    })
  }

  private async measure() {
    const pc = this.receiver
    if (!pc || pc.connectionState !== 'connected') return
    let lost = 0
    let packets = 0
    const stats = await pc.getStats().catch(() => null)
    stats?.forEach((item: { type: string; packetsLost?: number; packetsReceived?: number }) => {
      if (item.type !== 'inbound-rtp') return
      lost += item.packetsLost ?? 0
      packets += item.packetsReceived ?? 0
    })
    const newLost = Math.max(0, lost - this.lastStats.lost)
    const newPackets = Math.max(0, packets - this.lastStats.packets)
    this.lastStats = { lost, packets }
    const weak = newLost + newPackets > 0 && newLost / (newLost + newPackets) > WEAK_LOSS
    // Deux mesures de suite pour changer d'avis : un accroc isolé ne dérange personne.
    this.weakRounds = weak ? Math.min(4, this.weakRounds + 1) : Math.max(0, this.weakRounds - 1)
    const network: Network = this.weakRounds >= 2 ? 'weak' : this.weakRounds === 0 ? 'good' : this.network
    if (network !== this.network && !this.closed) {
      this.network = network
      this.emit()
    }
  }

  private emit() {
    if (this.closed) return
    this.onChange({
      remote: new Map([...this.received].map(([track, item]) => [track, item.media])),
      sending: this.report(),
      network: this.network,
    })
  }

  close() {
    this.closed = true
    window.clearInterval(this.statsTimer)
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer)
    for (const sender of this.senders.values()) {
      sender.closed = true
      if (sender.timer !== null) window.clearTimeout(sender.timer)
      sender.pc?.close()
    }
    this.senders.clear()
    this.receiver?.close()
    this.receiver = null
  }
}
