import type { MediaKind, Quality } from '@/lib/group-class/live/types'

/** Prise de vue et de son, et débits envoyés. Le coach émet mieux : tout le monde le regarde. */

export type MediaProblem = 'denied' | 'missing' | 'busy' | 'unsupported'

export class MediaError extends Error {
  readonly problem: MediaProblem

  constructor(problem: MediaProblem) {
    super(problem)
    this.name = 'MediaError'
    this.problem = problem
  }
}

export const canUseLive = () =>
  typeof RTCPeerConnection === 'function' && typeof navigator.mediaDevices?.getUserMedia === 'function'

function problemOf(error: unknown): MediaProblem {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing'
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy'
  return 'unsupported'
}

export type CaptureOptions = {
  coach: boolean
  deviceId?: string
  facing?: 'user' | 'environment'
  /** La réduction de bruit et l'annulation d'écho abîment la musique. */
  music?: boolean
}

export function constraintsFor(kind: MediaKind, options: CaptureOptions): MediaStreamConstraints {
  const device = options.deviceId ? { deviceId: { ideal: options.deviceId } } : {}
  if (kind === 'mic') {
    const clean = !options.music
    return {
      audio: { ...device, echoCancellation: clean, noiseSuppression: clean, autoGainControl: clean },
    }
  }
  return {
    video: {
      ...device,
      ...(options.deviceId ? {} : { facingMode: options.facing ?? 'user' }),
      width: { ideal: options.coach ? 1280 : 640 },
      height: { ideal: options.coach ? 720 : 360 },
      frameRate: { ideal: options.coach ? 30 : 15, max: 30 },
    },
  }
}

export async function capture(kind: MediaKind, options: CaptureOptions): Promise<MediaStreamTrack> {
  if (!navigator.mediaDevices?.getUserMedia) throw new MediaError('unsupported')
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraintsFor(kind, options))
    const [track] = stream.getTracks()
    if (!track) throw new MediaError('missing')
    return track
  } catch (error) {
    throw error instanceof MediaError ? error : new MediaError(problemOf(error))
  }
}

/** Deux qualités envoyées, de la plus basse à la plus haute. Chacun ne reçoit que celle qui lui sert. */
export function encodingsFor(kind: MediaKind, coach: boolean): RTCRtpEncodingParameters[] {
  if (kind === 'mic') return [{ maxBitrate: coach ? 96_000 : 32_000 }]
  return coach
    ? [
        { rid: 'l', scaleResolutionDownBy: 2, maxBitrate: 400_000 },
        { rid: 'h', scaleResolutionDownBy: 1, maxBitrate: 1_500_000 },
      ]
    : [
        { rid: 'l', scaleResolutionDownBy: 2, maxBitrate: 120_000, maxFramerate: 15 },
        { rid: 'h', scaleResolutionDownBy: 1, maxBitrate: 400_000, maxFramerate: 15 },
      ]
}

/** Six vignettes ou moins : assez grandes pour la meilleure qualité. */
export const tileQuality = (tiles: number): Quality => (tiles <= 6 ? 'h' : 'l')

export async function listDevices(): Promise<{ cameras: MediaDeviceInfo[]; mics: MediaDeviceInfo[] }> {
  const devices = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? []
  const named = (kind: MediaDeviceKind) => devices.filter((device) => device.kind === kind && device.deviceId)
  return { cameras: named('videoinput'), mics: named('audioinput') }
}

/** Niveau sonore, de 0 à 1. Renvoie la fonction d'arrêt. */
export function watchLevel(track: MediaStreamTrack, onLevel: (level: number) => void): () => void {
  if (typeof AudioContext !== 'function') return () => undefined
  const context = new AudioContext()
  const analyser = context.createAnalyser()
  analyser.fftSize = 512
  context.createMediaStreamSource(new MediaStream([track])).connect(analyser)
  const samples = new Uint8Array(analyser.fftSize)
  const timer = window.setInterval(() => {
    analyser.getByteTimeDomainData(samples)
    let sum = 0
    for (const sample of samples) sum += ((sample - 128) / 128) ** 2
    onLevel(Math.min(1, Math.sqrt(sum / samples.length) * 4))
  }, 120)
  return () => {
    window.clearInterval(timer)
    void context.close().catch(() => undefined)
  }
}
