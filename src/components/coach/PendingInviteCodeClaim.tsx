import { Check, Copy } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { useResolveCoachInviteClaim } from '@/hooks/useCoachInvitations'
import { formatInviteCode } from '@/lib/coach/client-invitations'
import type { CoachClient } from '@/lib/graphql/operations'
import { describeActionError } from '@/lib/ui/query-error'

/**
 * P2-02 — invitation en attente : code à transmettre si l'athlète utilise une
 * autre adresse, puis confirmation explicite du compte qui l'a saisi.
 */
export function PendingInviteCodeClaim({ client }: { client: CoachClient }) {
  const resolve = useResolveCoachInviteClaim()
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const code = formatInviteCode(client.invite_code)
  if (client.status !== 'pending' || (!code && !client.claimed_email)) return null

  async function handle(action: 'confirm-claim' | 'reject-claim') {
    setError(null)
    try {
      await resolve.mutateAsync({ clientId: client.id, action })
    } catch (resolveError) {
      setError(describeActionError(resolveError, 'Action impossible.'))
    }
  }

  async function copyCode() {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Copie impossible : sélectionnez le code à la main.')
    }
  }

  return (
    <div className="w-full space-y-2 text-xs text-muted-foreground" data-testid="pending-invite-code">
      {code ? (
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1">
            Autre adresse ? Transmettez le code{' '}
            <span className="font-mono font-bold text-foreground">{code}</span> : l’athlète le saisit
            dans Social → Rejoindre un coach, puis vous confirmez.
          </p>
          <Button
            type="button"
            variant="tonal"
            size="icon"
            className="shrink-0"
            aria-label={copied ? 'Code copié' : 'Copier le code'}
            data-testid="pending-invite-copy"
            onClick={() => void copyCode()}
          >
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          </Button>
          <span className="sr-only" aria-live="polite">
            {copied ? 'Code copié' : ''}
          </span>
        </div>
      ) : null}
      {client.claimed_email ? (
        <div
          className="flex flex-wrap items-center gap-2 rounded-xl bg-surface2 p-2"
          data-testid="pending-invite-claim"
        >
          <span className="text-foreground">
            Le compte <strong>{client.claimed_email}</strong> a saisi ce code.
          </span>
          <Button size="sm" disabled={resolve.isPending} onClick={() => void handle('confirm-claim')}>
            Confirmer
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={resolve.isPending}
            onClick={() => void handle('reject-claim')}
          >
            Refuser
          </Button>
        </div>
      ) : null}
      {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}
    </div>
  )
}
