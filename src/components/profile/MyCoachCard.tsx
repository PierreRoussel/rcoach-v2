import { useState } from 'react'
import { UserRound } from 'lucide-react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { heldIdentityLines } from '@/lib/coach/client-identity'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import {
  useMyCoaches,
  useRespondCoachInvitation,
  type MyCoach,
} from '@/hooks/useCoachInvitations'

function formatSince(value: string): string {
  return new Date(value).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** Profile card listing the athlete's coach(es); hidden when there is none. */
export function MyCoachCard() {
  const { data: coaches } = useMyCoaches()
  const respond = useRespondCoachInvitation()
  const [leaving, setLeaving] = useState<MyCoach | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!coaches?.length) return null

  async function confirmLeave() {
    if (!leaving) return
    const target = leaving
    setLeaving(null)
    setError(null)
    try {
      await respond.mutateAsync({ clientId: target.id, action: 'leave' })
    } catch (leaveError) {
      setError(leaveError instanceof Error ? leaveError.message : 'Action impossible.')
    }
  }

  return (
    <Card data-testid="my-coach-card">
      <CardHeader>
        <CardTitle className="text-base">{coaches.length > 1 ? 'Mes coachs' : 'Mon coach'}</CardTitle>
        <CardDescription className="text-sm">
          Votre coach voit vos séances et peut vous envoyer des programmes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {coaches.map((coach) => (
          <div key={coach.id} className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {coach.avatarUrl ? (
                  <img
                    src={coach.avatarUrl}
                    alt=""
                    className="size-10 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex size-10 items-center justify-center rounded-full bg-surface2">
                    <UserRound className="size-5" />
                  </span>
                )}
                <div>
                  <p className="font-semibold">{coach.coachName}</p>
                  {coach.businessName ? (
                    <p className="text-xs text-text2">{coach.businessName}</p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    Depuis le {formatSince(coach.since)}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                disabled={respond.isPending}
                onClick={() => setLeaving(coach)}
              >
                Quitter
              </Button>
            </div>
            {heldIdentityLines(coach.identity).length ? (
              <div
                className="rounded-xl bg-surface2 px-3 py-2 text-xs text-muted-foreground"
                data-testid="my-coach-held-identity"
              >
                <p className="font-semibold text-foreground">Informations détenues par votre coach</p>
                {heldIdentityLines(coach.identity).map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            ) : null}
          </div>
        ))}
        {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}
      </CardContent>

      <AlertDialog open={leaving !== null} onOpenChange={(open) => !open && setLeaving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Quitter {leaving?.coachName} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Votre coach ne verra plus vos séances. Vos données restent dans votre compte.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmLeave()}>Quitter</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
