import { createFileRoute, Navigate } from '@tanstack/react-router'
import { z } from 'zod'

import { activityFormat } from '@/components/activity/formats/registry'
import { SportPicker } from '@/components/activity/SportPicker'
import { SportSetup } from '@/components/activity/SportSetup'
import { useActivityStatus } from '@/lib/activity/activity-store'
import { sportFromSearch } from '@/lib/activity/sports'

export const Route = createFileRoute('/app/sport/')({
  /** Sport choisi, à préparer avant le départ. */
  validateSearch: z.object({
    sport: z.string().optional().catch(undefined),
    nom: z.string().trim().min(1).optional().catch(undefined),
  }),
  component: SportPickerPage,
})

function SportPickerPage() {
  const { sport: key, nom } = Route.useSearch()
  const sport = key ? sportFromSearch(key, nom) : null
  // Terminée mais pas encore enregistrée : on finit celle-ci d'abord.
  if (useActivityStatus() === 'finished') return <Navigate to="/app/sport/live" replace />
  return sport && activityFormat(sport.format).Setup ? <SportSetup key={sport.key} sport={sport} /> : <SportPicker />
}
