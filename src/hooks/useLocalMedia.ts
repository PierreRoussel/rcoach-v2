import { useCallback, useEffect, useRef, useState } from 'react'

import { MediaError, capture, type CaptureOptions, type MediaProblem } from '@/lib/group-class/live/media'
import type { MediaKind } from '@/lib/group-class/live/types'

type Tracks = Record<MediaKind, MediaStreamTrack | null>
type Settings = { cameraId: string; micId: string; facing: 'user' | 'environment'; music: boolean }

/** Téléphone ou tablette : une app en arrière-plan ne doit plus filmer. */
const isHandheld = () => window.matchMedia('(pointer: coarse)').matches

/** Caméra et micro de cet appareil. Rien n'est demandé tant que la personne n'allume pas. */
export function useLocalMedia({ coach }: { coach: boolean }) {
  const [tracks, setTracks] = useState<Tracks>({ camera: null, mic: null })
  const [settings, setSettings] = useState<Settings>({ cameraId: '', micId: '', facing: 'user', music: false })
  const [problem, setProblem] = useState<{ kind: MediaKind; problem: MediaProblem } | null>(null)
  const [pending, setPending] = useState<MediaKind | null>(null)
  /** Coupés parce que l'app est passée en arrière-plan. */
  const [interrupted, setInterrupted] = useState<MediaKind[]>([])
  const [muted, setMuted] = useState(false)
  const tracksRef = useRef<Tracks>(tracks)
  const aliveRef = useRef(true)

  const put = useCallback((kind: MediaKind, track: MediaStreamTrack | null) => {
    const previous = tracksRef.current[kind]
    if (previous !== track) previous?.stop()
    tracksRef.current = { ...tracksRef.current, [kind]: track }
    setTracks(tracksRef.current)
  }, [])

  const open = useCallback(
    async (kind: MediaKind, from: Settings) => {
      const options: CaptureOptions = {
        coach,
        deviceId: (kind === 'camera' ? from.cameraId : from.micId) || undefined,
        facing: from.facing,
        music: from.music,
      }
      setPending(kind)
      setProblem(null)
      try {
        // Beaucoup de téléphones refusent une deuxième caméra tant que la première tourne.
        if (kind === 'camera' && isHandheld()) tracksRef.current.camera?.stop()
        const track = await capture(kind, options)
        if (!aliveRef.current) {
          track.stop()
          return false
        }
        // Débranché, ou repris par une autre app.
        track.addEventListener('ended', () => {
          if (tracksRef.current[kind] === track) put(kind, null)
        })
        put(kind, track)
        setInterrupted((current) => current.filter((item) => item !== kind))
        return true
      } catch (error) {
        put(kind, null)
        setProblem({ kind, problem: error instanceof MediaError ? error.problem : 'unsupported' })
        return false
      } finally {
        setPending(null)
      }
    },
    [coach, put],
  )

  const turnOn = useCallback((kind: MediaKind) => open(kind, settings), [open, settings])
  const turnOff = useCallback(
    (kind: MediaKind) => {
      put(kind, null)
      setInterrupted((current) => current.filter((item) => item !== kind))
    },
    [put],
  )

  /** Nouveau réglage : la piste en cours est reprise avec lui. */
  const change = useCallback(
    async (next: Partial<Settings>) => {
      const merged = { ...settings, ...next }
      setSettings(merged)
      if (('cameraId' in next || 'facing' in next) && tracksRef.current.camera) await open('camera', merged)
      if (('micId' in next || 'music' in next) && tracksRef.current.mic) await open('mic', merged)
    },
    [open, settings],
  )

  useEffect(() => {
    const { mic } = tracksRef.current
    if (mic) mic.enabled = !muted
  }, [tracks.mic, muted])

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden' || !isHandheld()) return
      const on = (['camera', 'mic'] as const).filter((kind) => tracksRef.current[kind])
      if (on.length === 0) return
      for (const kind of on) put(kind, null)
      setInterrupted(on)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [put])

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      tracksRef.current.camera?.stop()
      tracksRef.current.mic?.stop()
    }
  }, [])

  return {
    ...tracks,
    settings,
    problem,
    pending,
    interrupted,
    muted,
    setMuted,
    turnOn,
    turnOff,
    change,
    clearProblem: () => setProblem(null),
  }
}

export type LocalMedia = ReturnType<typeof useLocalMedia>
