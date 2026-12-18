import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Send, ShieldCheck } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { useRequestCoachSharing } from '@/hooks/useCoach'
import {
  NOT_SHARED_HOW_TO,
  missingSharingLabel,
  resolveCoachDataAccess,
  sharingRequestStatus,
} from '@/lib/coach/data-sharing'
import type { CoachClient } from '@/lib/graphql/operations'
import { describeActionError } from '@/lib/ui/query-error'

const day = (date: Date) => format(date, 'd MMMM', { locale: fr })

/**
 * Fiche client : ce que l'athlète ne partage pas encore, comment il peut l'activer,
 * et le bouton « Demander le partage » (une demande par semaine au plus).
 */
export function ClientSharingRequestCard({ relation, clientName }: { relation: CoachClient; clientName: string }) {
  const request = useRequestCoachSharing()
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)
  const status = sharingRequestStatus(relation)
  const missing = missingSharingLabel(resolveCoachDataAccess(relation, false))

  if (status.kind === 'not_needed' || !missing) return null

  async function send() {
    setFeedback(null)
    try {
      const result = await request.mutateAsync(relation.id)
      setFeedback({
        variant: 'success',
        text: result.emailed
          ? `Demande envoyée à ${clientName} par email et dans l’app.`
          : `Demande envoyée : ${clientName} la verra dans l’app.`,
      })
    } catch (error) {
      setFeedback({ variant: 'error', text: describeActionError(error, 'Demande impossible.') })
    }
  }

  return (
    <div
      className="flex flex-wrap items-center gap-3 rounded-[20px] bg-surface2 p-4"
      data-testid="client-sharing-request"
    >
      <ShieldCheck className="size-5 shrink-0 text-text2" aria-hidden />
      <div className="min-w-48 flex-1 space-y-0.5">
        <p className="text-sm font-semibold">Non partagé par l’athlète : {missing}</p>
        <p className="text-xs text-text2">
          {NOT_SHARED_HOW_TO}
          {status.kind === 'pending'
            ? ` Demande envoyée le ${day(status.requestedAt)}, relance possible le ${day(status.nextAt)}.`
            : ''}
        </p>
        {feedback ? <FeedbackMessage variant={feedback.variant}>{feedback.text}</FeedbackMessage> : null}
      </div>
      <Button
        size="sm"
        variant="soft"
        className="shrink-0 bg-surface"
        data-testid="client-sharing-request-button"
        disabled={status.kind === 'pending' || request.isPending}
        onClick={() => void send()}
      >
        <Send className="size-4" aria-hidden />
        {status.kind === 'pending' ? 'Demande envoyée' : 'Demander le partage'}
      </Button>
    </div>
  )
}
