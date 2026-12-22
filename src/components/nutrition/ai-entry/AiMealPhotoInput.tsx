import { Camera, Images, RotateCw } from 'lucide-react'
import { useRef } from 'react'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { AI_MEAL_PHOTO_NOTE_MAX_LENGTH } from '@/lib/nutrition/ai-entry/contract'

export type MealPhoto = { file: File; url: string; rotation: number }

type AiMealPhotoInputProps = {
  photo: MealPhoto | null
  note: string
  disabled: boolean
  onPick: (file: File) => void
  onRotate: () => void
  onRetake: () => void
  onNoteChange: (note: string) => void
}

/** Prise de vue puis aperçu ; rien n'est envoyé avant « Analyser ». */
export function AiMealPhotoInput({
  photo,
  note,
  disabled,
  onPick,
  onRotate,
  onRetake,
  onNoteChange,
}: AiMealPhotoInputProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Vidé pour pouvoir reprendre le même fichier.
    event.target.value = ''
    if (file) onPick(file)
  }

  if (photo) {
    return (
      <div className="space-y-4">
        <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-surface">
          <img
            src={photo.url}
            alt="Ton repas"
            className="size-full object-contain"
            style={{ transform: `rotate(${photo.rotation}deg)` }}
          />
        </div>
        <div className="flex gap-3">
          <Button type="button" variant="soft" className="min-h-12 flex-1" disabled={disabled} onClick={onRetake}>
            <Camera className="size-[18px]" aria-hidden />
            Reprendre
          </Button>
          <Button type="button" variant="soft" className="min-h-12 flex-1" disabled={disabled} onClick={onRotate}>
            <RotateCw className="size-[18px]" aria-hidden />
            Pivoter
          </Button>
        </div>
        <div className="space-y-2">
          <label htmlFor="ai-meal-photo-note" className="block text-[13px] font-semibold text-foreground">
            Précision (facultatif)
          </label>
          <Textarea
            id="ai-meal-photo-note"
            value={note}
            maxLength={AI_MEAL_PHOTO_NOTE_MAX_LENGTH}
            disabled={disabled}
            onChange={(event) => onNoteChange(event.target.value)}
            placeholder="Ex. 200 g de riz, 1 cuillère d’huile"
            rows={2}
            className="min-h-20 rounded-2xl border-line-strong bg-surface p-4 text-base md:text-base"
          />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-text2">Cadre toute l’assiette, légèrement de côté, avec un couvert visible.</p>
      <Button
        type="button"
        variant="tonal"
        className="min-h-12 w-full rounded-3xl"
        disabled={disabled}
        onClick={() => cameraInputRef.current?.click()}
      >
        <Camera className="size-[18px]" aria-hidden />
        Prendre une photo
      </Button>
      <Button
        type="button"
        variant="tonal"
        className="min-h-12 w-full rounded-3xl"
        disabled={disabled}
        onClick={() => galleryInputRef.current?.click()}
      >
        <Images className="size-[18px]" aria-hidden />
        Choisir une image
      </Button>
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
        aria-label="Appareil photo"
        data-testid="ai-meal-photo-camera"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
        aria-label="Galerie"
        data-testid="ai-meal-photo-gallery"
      />
    </div>
  )
}
