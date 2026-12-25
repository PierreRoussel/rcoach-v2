import { Camera, LoaderCircle, Maximize2, RotateCw } from 'lucide-react'
import { useState, type CSSProperties } from 'react'

import { MealPhotoImage, type MealPhoto } from '@/components/nutrition/ai-entry/MealPhotoImage'
import { Button } from '@/components/ui/button'

type AiMealPhotoHeroProps = {
  photo: MealPhoto
  /** Revue : photo moins haute, pour laisser la place aux aliments. */
  compact: boolean
  isAnalyzing: boolean
  onEnlarge: () => void
  onRotate: () => void
  onRetake: () => void
}

/**
 * Photo bord à bord en tête d'écran. Au défilement, une bande de la photo reste
 * épinglée : on garde l'assiette sous les yeux en corrigeant les aliments.
 */
export function AiMealPhotoHero({
  photo,
  compact,
  isAnalyzing,
  onEnlarge,
  onRotate,
  onRetake,
}: AiMealPhotoHeroProps) {
  const [ratio, setRatio] = useState(4 / 3)
  const displayRatio = photo.rotation % 180 === 0 ? ratio : 1 / ratio
  const maxHeight = compact ? '34dvh' : '52dvh'

  return (
    <div
      className="sticky z-10 mx-auto w-full max-w-lg overflow-hidden bg-surface transition-[height,top] duration-300 ease-out"
      style={
        {
          '--photo-h': `clamp(13rem, min(100vw, 32rem) / ${displayRatio.toFixed(4)}, ${maxHeight})`,
          height: 'var(--photo-h)',
          top: 'calc(env(safe-area-inset-top) + 6rem - var(--photo-h))',
        } as CSSProperties
      }
      data-testid="ai-meal-photo-hero"
    >
      <button
        type="button"
        className="block size-full outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-focus"
        aria-label="Agrandir la photo"
        onClick={onEnlarge}
      >
        <MealPhotoImage photo={photo} fit="cover" onRatio={setRatio} />
      </button>

      {isAnalyzing ? (
        <>
          <span className="ai-meal-scan" aria-hidden />
          <span
            className="absolute right-5 bottom-9 inline-flex h-11 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold text-foreground"
            aria-hidden
          >
            <LoaderCircle className="size-[18px] animate-spin text-brand-accent" />
            Analyse du repas…
          </span>
        </>
      ) : compact ? (
        <span
          className="pointer-events-none absolute right-5 bottom-9 grid size-11 place-items-center rounded-full bg-surface text-foreground"
          aria-hidden
        >
          <Maximize2 className="size-[18px]" />
        </span>
      ) : (
        <div className="absolute right-5 bottom-9 flex gap-2">
          <Button type="button" size="sm" className="bg-surface px-4 text-foreground hover:bg-surface" onClick={onRetake}>
            <Camera className="size-[18px]" aria-hidden />
            Reprendre
          </Button>
          <Button type="button" size="icon" className="hover:bg-surface" aria-label="Pivoter" onClick={onRotate}>
            <RotateCw className="size-[18px]" aria-hidden />
          </Button>
        </div>
      )}

      {/* Bord haut arrondi du contenu, épinglé avec la photo. */}
      <span className="pointer-events-none absolute inset-x-0 -bottom-px h-6 rounded-t-[28px] bg-bg" aria-hidden />
    </div>
  )
}
