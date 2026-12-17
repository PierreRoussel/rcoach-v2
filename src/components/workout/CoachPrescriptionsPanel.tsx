import { useNavigate } from '@tanstack/react-router'
import { Play } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Pill } from '@/design-system'
import {
  useAthleteCoachPrescriptions,
  useCoachPrescription,
} from '@/hooks/useCoachPrescription'
import { coachPrescriptionToActiveExercises } from '@/lib/coach/prescription-to-active'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { confirmReplaceActiveWorkout } from '@/lib/workout/replace-active-workout'

type CoachPrescriptionsPanelProps = {
  className?: string
}

function CoachPrescriptionStartButton({ prescriptionId }: { prescriptionId: string }) {
  const navigate = useNavigate()
  const { data: prescription } = useCoachPrescription(prescriptionId)
  const startFromPrescription = useActiveWorkoutStore(
    (state) => state.startWorkoutFromPrescription,
  )

  async function handleStart() {
    if (!prescription) {
      return
    }
    if (!(await confirmReplaceActiveWorkout())) {
      return
    }

    const exercises = coachPrescriptionToActiveExercises(prescription)
    await startFromPrescription(
      prescription.title,
      exercises,
      prescription.id,
      90,
    )
    await navigate({ to: '/app/workout/active' })
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="define"
      disabled={!prescription}
      onClick={() => void handleStart()}
    >
      <Play className="size-4" />
      Démarrer
    </Button>
  )
}

export function CoachPrescriptionsPanel({ className }: CoachPrescriptionsPanelProps) {
  const {
    data: prescriptions = [],
    isLoading,
    error,
    refetch,
    isRefetching,
  } = useAthleteCoachPrescriptions()

  if (isLoading) {
    return null
  }

  if (error) {
    // P2-06 : erreur visible avec possibilité de réessayer.
    return (
      <Card className={className ?? 'rounded-[20px] p-5'} role="alert">
        <h2 className="text-base font-bold">Coach</h2>
        <p className="mt-1 text-sm text-text2">Impossible de charger les séances de votre coach.</p>
        <Button
          type="button"
          size="sm"
          variant="soft"
          className="mt-3"
          disabled={isRefetching}
          onClick={() => void refetch()}
        >
          Réessayer
        </Button>
      </Card>
    )
  }

  if (prescriptions.length === 0) {
    return null
  }

  return (
    <Card className={className ?? 'rounded-[20px] p-5'}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-bold">Coach</h2>
        <Pill tone="accent">Prescriptions</Pill>
      </div>
      <ul className="space-y-3">
        {prescriptions.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface2 p-3"
          >
            <div>
              <p className="text-sm font-bold">{item.title}</p>
              <p className="text-xs text-text2">
                {item.coach?.display_name
                  ? `Par ${item.coach.display_name}`
                  : 'Séance coach'}
              </p>
            </div>
            <CoachPrescriptionStartButton prescriptionId={item.id} />
          </li>
        ))}
      </ul>
    </Card>
  )
}