import { ChevronLeft, ChevronRight, Copy, Mail } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { weeklyReviewMailto, type ClientWeeklyReview } from '@/lib/coach/client-weekly-review'

/**
 * Contrôles partagés par la tuile « Bilan de la semaine » de la fiche client et la
 * page « Bilans de la semaine » (SPEC-COACH-010) : navigation de semaine, copie, email.
 */

type WeeklyReviewWeekNavProps = {
  /** Décalage en semaines par rapport à la semaine en cours (≤ 0). */
  offset: number
  onChange: (offset: number) => void
  /** Nombre de semaines consultables en arrière. */
  maxWeeksBack: number
  /** Offset de « retour » proposé quand on s'en éloigne (0 = cette semaine). */
  homeOffset?: number
  homeLabel?: string
}

export function WeeklyReviewWeekNav({
  offset,
  onChange,
  maxWeeksBack,
  homeOffset = 0,
  homeLabel = 'Cette semaine',
}: WeeklyReviewWeekNavProps) {
  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="tonal"
        size="icon-tonal"
        aria-label="Semaine précédente"
        disabled={offset <= -maxWeeksBack}
        onClick={() => onChange(offset - 1)}
      >
        <ChevronLeft className="size-5" aria-hidden />
      </Button>
      {offset !== homeOffset ? (
        <Button type="button" variant="tonal" size="sm" onClick={() => onChange(homeOffset)}>
          {homeLabel}
        </Button>
      ) : null}
      <Button
        type="button"
        variant="tonal"
        size="icon-tonal"
        aria-label="Semaine suivante"
        disabled={offset >= 0}
        onClick={() => onChange(offset + 1)}
      >
        <ChevronRight className="size-5" aria-hidden />
      </Button>
    </div>
  )
}

/** Copie le texte du bilan dans le presse-papiers, avec un toast de confirmation. */
async function copyWeeklyReviewText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('Bilan copié : collez-le dans un message ou un email.')
  } catch {
    toast.error('Copie impossible : sélectionnez le texte du bilan à la main.')
  }
}

type WeeklyReviewActionButtonsProps = {
  text: string
  review: ClientWeeklyReview
  clientName: string
  email?: string | null
  /** Libellé accessible du bouton de copie (plusieurs boutons sur une même page). */
  copyAriaLabel?: string
  copyTestId?: string
}

/** « Copier le bilan » et « Envoyer par email » (si une adresse est connue). */
export function WeeklyReviewActionButtons({
  text,
  review,
  clientName,
  email,
  copyAriaLabel,
  copyTestId = 'weekly-review-copy',
}: WeeklyReviewActionButtonsProps) {
  return (
    <>
      <Button
        type="button"
        variant="define"
        onClick={() => void copyWeeklyReviewText(text)}
        aria-label={copyAriaLabel}
        data-testid={copyTestId}
      >
        <Copy className="size-4" aria-hidden />
        Copier le bilan
      </Button>
      {email ? (
        <Button variant="soft" size="sm" asChild>
          <a href={weeklyReviewMailto(email, clientName, review)} aria-label={`Envoyer le bilan par email à ${clientName}`}>
            <Mail className="size-4" aria-hidden />
            Envoyer par email
          </a>
        </Button>
      ) : null}
    </>
  )
}
