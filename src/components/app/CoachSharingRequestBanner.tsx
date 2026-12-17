import { Link } from '@tanstack/react-router'
import { ShieldCheck } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useDismissCoachSharingRequest, useMyCoaches } from '@/hooks/useCoachInvitations'

/**
 * Opt-in athlète : un coach demande le partage des données de santé.
 * Renvoie vers la carte « Mon coach » (Social › Mon cercle, choix catégorie par catégorie)
 * ou « Pas maintenant ».
 */
export function CoachSharingRequestBanner() {
  const { data: coaches } = useMyCoaches()
  const dismiss = useDismissCoachSharingRequest()
  const requests = (coaches ?? []).filter((coach) => coach.sharingRequestedAt)

  if (!requests.length) return null

  return (
    <section className="space-y-2" data-testid="coach-sharing-request-banner">
      {requests.map((coach) => (
        <div key={coach.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface2 p-4">
          <p className="flex items-center gap-2 text-sm">
            <ShieldCheck className="size-4 shrink-0" aria-hidden />
            <span>
              <strong>{coach.coachName}</strong> vous demande de partager votre poids, vos mensurations et votre
              nutrition. Vous choisissez quoi partager.
            </span>
          </p>
          <div className="flex gap-2">
            <Button size="sm" asChild>
              <Link
                to="/app/friends"
                search={{ tab: 'cercle' }}
                hash={`coach-sharing-${coach.id}`}
              >
                Choisir
              </Link>
            </Button>
            <Button size="sm" variant="ghost" disabled={dismiss.isPending} onClick={() => dismiss.mutate(coach.id)}>
              Pas maintenant
            </Button>
          </div>
        </div>
      ))}
    </section>
  )
}
