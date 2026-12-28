import { Camera } from 'lucide-react'
import { useEffect, type RefObject } from 'react'

const CORNERS = [
  'top-5 left-5 rounded-tl-[20px] border-t-3 border-l-3',
  'top-5 right-5 rounded-tr-[20px] border-t-3 border-r-3',
  'bottom-5 left-5 rounded-bl-[20px] border-b-3 border-l-3',
  'right-5 bottom-5 rounded-br-[20px] border-r-3 border-b-3',
]

type AiMealViewfinderProps = {
  disabled: boolean
  /** Caméra ouverte : l'image s'affiche en direct dans le viseur. */
  stream: MediaStream | null
  videoRef: RefObject<HTMLVideoElement | null>
  onOpenCamera: () => void
  onReady: () => void
  onCapture: () => void
}

/** Grand viseur : montre le cadrage attendu, puis l'image de la caméra en direct. */
export function AiMealViewfinder({
  disabled,
  stream,
  videoRef,
  onOpenCamera,
  onReady,
  onCapture,
}: AiMealViewfinderProps) {
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream
  }, [stream, videoRef])

  return (
    <button
      type="button"
      className="relative flex h-[46dvh] min-h-64 w-full flex-col items-center justify-center gap-5 overflow-hidden rounded-[20px] bg-surface p-10 outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus disabled:opacity-50"
      disabled={disabled}
      onClick={stream ? onCapture : onOpenCamera}
      aria-label={stream ? 'Prendre la photo' : 'Ouvrir l’appareil photo'}
      aria-describedby={stream ? undefined : 'ai-meal-photo-tip'}
    >
      {stream ? (
        <video
          ref={videoRef}
          className="absolute inset-0 size-full object-cover"
          autoPlay
          muted
          playsInline
          onLoadedData={onReady}
          data-testid="ai-meal-camera-video"
        />
      ) : null}
      {CORNERS.map((corner) => (
        <span key={corner} className={`absolute size-10 border-accent-ui ${corner}`} aria-hidden />
      ))}
      {stream ? null : (
        <>
          <span
            className="grid aspect-square min-h-0 max-w-full flex-1 place-items-center rounded-full border-2 border-dashed border-line-strong"
            aria-hidden
          >
            <span className="grid size-20 place-items-center rounded-full bg-surface2 text-brand-accent">
              <Camera className="size-9" strokeWidth={1.75} />
            </span>
          </span>
          <span id="ai-meal-photo-tip" className="max-w-64 text-center text-sm text-text2">
            Cadre toute l’assiette, légèrement de côté, avec un couvert visible.
          </span>
        </>
      )}
    </button>
  )
}
