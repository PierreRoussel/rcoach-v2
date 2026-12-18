import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useClaimCoachInvite } from '@/hooks/useCoachInvitations'
import { parseInviteCodeInput } from '@/lib/coach/client-invitations'
import { describeActionError } from '@/lib/ui/query-error'

/**
 * P2-02 — invitation envoyée à une autre adresse : l'athlète saisit le code
 * transmis par son coach. La relation n'existe qu'après confirmation du coach.
 */
export function ClaimCoachInviteCard() {
  const claim = useClaimCoachInvite()
  const [value, setValue] = useState('')
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const code = parseInviteCodeInput(value)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!code) return
    setMessage(null)
    try {
      const result = await claim.mutateAsync(code)
      setValue('')
      setMessage({
        tone: 'success',
        text: `Demande envoyée à ${result.coachName}. Elle sera active dès sa confirmation.`,
      })
    } catch (error) {
      setMessage({ tone: 'error', text: describeActionError(error, 'Code refusé.') })
    }
  }

  return (
    <Card data-testid="claim-coach-invite-card">
      <CardHeader>
        <CardTitle className="text-base">Rejoindre un coach</CardTitle>
        <CardDescription className="text-sm">
          Invitation reçue sur une autre adresse email ? Saisissez le code donné par votre coach.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => void submit(event)}>
          <div className="space-y-1">
            <Label htmlFor="coach-invite-code">Code d’invitation</Label>
            <Input
              id="coach-invite-code"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="ABCDE-12345"
              autoComplete="off"
              className="font-mono uppercase"
            />
          </div>
          <Button type="submit" disabled={!code || claim.isPending}>
            Envoyer
          </Button>
        </form>
        {message ? (
          <FeedbackMessage variant={message.tone} className="mt-2">
            {message.text}
          </FeedbackMessage>
        ) : null}
      </CardContent>
    </Card>
  )
}
