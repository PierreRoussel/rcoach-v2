import { cn } from '@/lib/utils'

export type MealPhoto = { file: File; url: string; rotation: number }

type MealPhotoImageProps = {
  photo: MealPhoto
  fit: 'cover' | 'contain'
  /** Largeur / hauteur du fichier, avant rotation. */
  onRatio?: (ratio: number) => void
}

/** Photo pivotée qui remplit toujours son cadre, y compris à 90° et 270°. */
export function MealPhotoImage({ photo, fit, onRatio }: MealPhotoImageProps) {
  const sideways = photo.rotation % 180 !== 0
  return (
    <span className="relative block size-full overflow-hidden [container-type:size]">
      <img
        src={photo.url}
        alt="Ton repas"
        className={cn(
          'absolute top-1/2 left-1/2 max-w-none',
          sideways ? 'h-[100cqw] w-[100cqh]' : 'h-[100cqh] w-[100cqw]',
          fit === 'cover' ? 'object-cover' : 'object-contain',
        )}
        style={{ transform: `translate(-50%, -50%) rotate(${photo.rotation}deg)` }}
        onLoad={({ currentTarget }) => {
          if (currentTarget.naturalHeight > 0) onRatio?.(currentTarget.naturalWidth / currentTarget.naturalHeight)
        }}
      />
    </span>
  )
}
