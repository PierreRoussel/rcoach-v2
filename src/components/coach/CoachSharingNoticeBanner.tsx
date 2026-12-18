import { Link } from '@tanstack/react-router'
import { ArrowRight, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useCoachClients } from '@/hooks/useCoach'
import { summarizeCoachSharing } from '@/lib/coach/data-sharing'
import { useAuth } from '@/lib/nhost/AuthProvider'

const dismissKey = (userId: string) => `rcoach:coach-sharing-notice:${userId}`

function readDismissed(userId: string | undefined) {
  if (!userId) return false
  try {
    return localStorage.getItem(dismissKey(userId)) === '1'
  } catch {
    return false
  }
}

/**
 * Opt-in athlète (adr-coach-data-sharing-opt-in) : prévient le coach que poids,
 * mensurations et nutrition ne sont visibles qu'avec l'accord de chaque athlète,
 * et qu'il peut le leur demander depuis leur fiche. Masquable.
 */
export function CoachSharingNoticeBanner() {
  const { user } = useAuth()
  const { data: clients } = useCoachClients()
  const [dismissed, setDismissed] = useState(() => readDismissed(user?.id))
  const summary = summarizeCoachSharing(clients ?? [])

  if (dismissed || summary.active === 0 || summary.full === summary.active) return null

  function dismiss() {
    setDismissed(true)
    try {
      if (user?.id) localStorage.setItem(dismissKey(user.id), '1')
    } catch {
      // ignore
    }
  }

  return (
    <Card
      className="flex flex-row items-start gap-3 rounded-[20px] border-0 bg-soft-primary p-4 sm:p-5"
      data-testid="coach-sharing-notice"
    >
      <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-accent" aria-hidden />
      {/* Mobile : texte puis bouton empilés (sinon le texte est écrasé en colonne étroite). */}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-3 sm:flex-row">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-bold text-foreground">
            Poids, mensurations et nutrition : avec l’accord de vos athlètes
          </p>
          <p className="text-sm text-text2">
            Ce sont des données de santé : chaque athlète choisit ce qu’il vous partage.{' '}
            <span data-testid="coach-sharing-notice-count">
              {summary.full} client{summary.full > 1 ? 's' : ''} sur {summary.active} partage
              {summary.full > 1 ? 'nt' : ''} tout.
            </span>{' '}
            Demandez-leur depuis leur fiche.
          </p>
        </div>
        <Button variant="tonal" size="sm" className="shrink-0 bg-surface" asChild>
          <Link to="/coach/clients">
            Voir les clients
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Button>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="size-11 shrink-0 bg-transparent md:size-9"
        onClick={dismiss}
        aria-label="Masquer"
      >
        <X className="size-4" aria-hidden />
      </Button>
    </Card>
  )
}
