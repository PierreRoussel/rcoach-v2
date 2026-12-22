import { useEffect, useState } from 'react'

import { exportShareCardElement, STORY_EXPORT_PIXEL_RATIO } from '@/lib/workout/share-image'

type PreparedImage = { element: HTMLElement; content: unknown; blob: Blob | null; error: unknown }

/**
 * Prépare l'image d'une story dès l'affichage, puis à chaque changement de `content`
 * (objet mémoïsé par l'appelant), pour que le partage suive directement le clic.
 * L'image d'un ancien contenu n'est jamais renvoyée.
 */
export function useStoryImage(element: HTMLElement | null, content: unknown) {
  const [prepared, setPrepared] = useState<PreparedImage | null>(null)

  useEffect(() => {
    if (!element) {
      return
    }
    let stale = false
    // Court délai : une saisie (lieu) ne relance pas un export à chaque lettre.
    const timer = window.setTimeout(() => {
      exportShareCardElement(element, { pixelRatio: STORY_EXPORT_PIXEL_RATIO }).then(
        (blob) => {
          if (!stale) setPrepared({ element, content, blob, error: null })
        },
        (error: unknown) => {
          if (!stale) setPrepared({ element, content, blob: null, error })
        },
      )
    }, 150)
    return () => {
      stale = true
      window.clearTimeout(timer)
    }
  }, [content, element])

  const current =
    prepared && prepared.element === element && prepared.content === content ? prepared : null
  return {
    blob: current?.blob ?? null,
    error: current?.error ?? null,
    isPreparing: element != null && current == null,
  }
}
