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
import { Switch } from '@/components/ui/switch'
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
  useUpdateCoachSharing,
  type CoachDataSharing,
  type MyCoach,
} from '@/hooks/useCoachInvitations'
import { describeActionError } from '@/lib/ui/query-error'

function formatSince(value: string): string {
  return new Date(value).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** Profile card listing the athlete's coach(es); hidden when there is none. */
const SHARING_OPTIONS: Array<{ key: keyof CoachDataSharing; label: string; hint: string }> = [
  {
    key: 'bodyMetrics',
    label: 'Poids et mensurations',
    hint: 'Poids, tour de taille, taille, âge et sexe.',
  },
  {
    key: 'nutrition',
    label: 'Nutrition',
    hint: 'Journal alimentaire et objectifs caloriques.',
  },
]

/** Opt-in RGPD : données de santé partagées coach par coach, désactivées par défaut. */
function CoachSharingControls({ coach }: { coach: MyCoach }) {
  const update = useUpdateCoachSharing()
  const [error, setError] = useState<string | null>(null)

  async function toggle(key: keyof CoachDataSharing, value: boolean) {
    setError(null)
    try {
      await update.mutateAsync({ clientId: coach.id, sharing: { [key]: value } })
    } catch (toggleError) {
      setError(describeActionError(toggleError, 'Action impossible.'))
    }
  }

  return (
    <div
      id={`coach-sharing-${coach.id}`}
      className={`space-y-2 rounded-xl bg-surface2 px-3 py-2.5 ${coach.sharingRequestedAt ? 'ring-2 ring-primary' : ''}`}
      data-testid="my-coach-sharing"
    >
      <p className="text-xs font-semibold text-foreground">Données de santé partagées</p>
      {coach.sharingRequestedAt ? (
        <p className="text-xs text-text2" data-testid="my-coach-sharing-requested">
          {coach.coachName} vous demande de partager ces données. Choisissez ci-dessous, rien n&apos;est partagé sans
          votre accord.
        </p>
      ) : null}
      {SHARING_OPTIONS.map((option) => {
        const id = `coach-sharing-${coach.id}-${option.key}`
        return (
          <div key={option.key} className="flex items-center justify-between gap-3">
            <label htmlFor={id} className="min-w-0 text-sm">
              <span className="block font-medium">{option.label}</span>
              <span className="block text-xs text-muted-foreground">{option.hint}</span>
            </label>
            <Switch
              id={id}
              data-testid={`my-coach-sharing-${option.key}`}
              checked={coach.sharing?.[option.key] ?? false}
              onCheckedChange={(checked) => void toggle(option.key, checked)}
            />
          </div>
        )
      })}
      {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}
    </div>
  )
}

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
      setError(describeActionError(leaveError, 'Action impossible.'))
    }
  }

  return (
    <Card data-testid="my-coach-card">
      <CardHeader>
        <CardTitle className="text-base">{coaches.length > 1 ? 'Mes coachs' : 'Mon coach'}</CardTitle>
        <CardDescription className="text-sm">
          Votre coach voit vos séances et peut vous envoyer des programmes. Poids, mensurations et
          nutrition ne sont partagés que si vous l&apos;activez.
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
            <CoachSharingControls coach={coach} />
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
