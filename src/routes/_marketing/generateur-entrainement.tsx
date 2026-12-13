import { createFileRoute } from '@tanstack/react-router'

import { WorkoutGeneratorView } from '@/components/marketing/WorkoutGeneratorView'

export const Route = createFileRoute('/_marketing/generateur-entrainement')({
  component: WorkoutGeneratorPage,
})

function WorkoutGeneratorPage() {
  return <WorkoutGeneratorView />
}