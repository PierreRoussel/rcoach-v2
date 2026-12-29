import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { PastActivityForm } from '@/components/activity/PastActivityForm'
import { findSport, MAX_SPORT_LABEL, OTHER_SPORT } from '@/lib/activity/sports'

export const Route = createFileRoute('/app/sport/past')({
  // Sans importer le catalogue des sports : ce bloc est chargé avec l'entrée de l'app.
  validateSearch: z.object({
    sport: z.string().catch(''),
    /** Nom libre d'un sport absent de la liste. */
    nom: z.string().trim().min(1).optional().catch(undefined),
  }),
  component: PastActivityPage,
})

function PastActivityPage() {
  const { sport: key, nom } = Route.useSearch()
  const sport = findSport(key)
  const label = sport.key === OTHER_SPORT.key && nom ? nom.slice(0, MAX_SPORT_LABEL) : sport.label
  return <PastActivityForm key={`${sport.key}:${label}`} sport={{ ...sport, label }} />
}
