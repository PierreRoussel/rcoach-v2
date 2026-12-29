import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { PastActivityForm } from '@/components/activity/PastActivityForm'
import { findSport, MAX_SPORT_LABEL, OTHER_SPORT } from '@/lib/activity/sports'

export const Route = createFileRoute('/app/sport/past')({
  validateSearch: z.object({
    sport: z.string().catch(OTHER_SPORT.key),
    /** Nom libre d'un sport absent de la liste. */
    nom: z.string().trim().min(1).max(MAX_SPORT_LABEL).optional().catch(undefined),
  }),
  component: PastActivityPage,
})

function PastActivityPage() {
  const { sport: key, nom } = Route.useSearch()
  const sport = findSport(key)
  const label = sport.key === OTHER_SPORT.key && nom ? nom : sport.label
  return <PastActivityForm key={`${sport.key}:${label}`} sport={{ ...sport, label }} />
}
