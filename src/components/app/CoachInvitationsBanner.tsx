import { useState } from 'react'
import { Check, UserPlus, X } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import {
  useReceivedCoachInvitations,
  useRespondCoachInvitation,
} from '@/hooks/useCoachInvitations'
import { describeActionError } from '@/lib/ui/query-error'

export function CoachInvitationsBanner() {
  const { data: invitations } = useReceivedCoachInvitations()
  const respond = useRespondCoachInvitation()
  const [message, setMessage] = useState<{ variant: 'success' | 'error'; text: string } | null>(
    null,
  )

  async function handle(clientId: string, coachName: string, action: 'accept' | 'decline') {
    setMessage(null)
    try {
      await respond.mutateAsync({ clientId, action })
      setMessage({
        variant: 'success',
        text:
          action === 'accept'
            ? `Vous êtes maintenant suivi par ${coachName}.`
            : `Invitation de ${coachName} refusée.`,
      })
    } catch (error) {
      setMessage({
        variant: 'error',
        text: describeActionError(error, "Impossible de traiter l'invitation."),
      })
    }
  }

  if (!invitations?.length && !message) return null

  return (
    <section className="space-y-2" data-testid="coach-invitations-banner">
      {invitations?.map((invitation) => (
        <div
          key={invitation.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface2 p-4"
        >
          <p className="flex items-center gap-2 text-sm">
            <UserPlus className="size-4 shrink-0" />
            <span>
              <strong>{invitation.coachName}</strong> vous invite à le rejoindre comme coach. Il
              pourra voir vos séances et vous envoyer des programmes.
            </span>
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={respond.isPending}
              onClick={() => void handle(invitation.id, invitation.coachName, 'accept')}
            >
              <Check className="size-4" />
              Accepter
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={respond.isPending}
              onClick={() => void handle(invitation.id, invitation.coachName, 'decline')}
            >
              <X className="size-4" />
              Refuser
            </Button>
          </div>
        </div>
      ))}
      {message ? <FeedbackMessage variant={message.variant}>{message.text}</FeedbackMessage> : null}
    </section>
  )
}
