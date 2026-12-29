import { createFileRoute, Navigate } from '@tanstack/react-router'

import { SportPicker } from '@/components/activity/SportPicker'
import { useActivityStatus } from '@/lib/activity/activity-store'

export const Route = createFileRoute('/app/sport/')({
  component: SportPickerPage,
})

function SportPickerPage() {
  // Terminée mais pas encore enregistrée : on finit celle-ci d'abord.
  return useActivityStatus() === 'finished' ? <Navigate to="/app/sport/live" replace /> : <SportPicker />
}
