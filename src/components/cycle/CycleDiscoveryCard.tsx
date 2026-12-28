import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { useWorkoutStreakDates } from '@/hooks/useWorkouts'
import { useUserMeasurements } from '@/hooks/useUserMeasurements'
import { MIN_AGE } from '@/lib/cycle/age'
import { setPrivate, usePrivateStore } from '@/lib/cycle/private-store'

/** Séances terminées avant de proposer le suivi. */
const MIN_WORKOUTS = 3

export function CycleDiscoveryCard() {
  const { data } = useUserMeasurements()
  // Ces lectures ne dépendent jamais du suivi : le réseau ne doit pas le révéler.
  const tooYoung = data?.age != null && data.age < MIN_AGE
  return data?.sex === 'female' && !tooYoung ? <DiscoveryCard /> : null
}

function DiscoveryCard() {
  const [now] = useState(() => new Date())
  const { data: workouts = [] } = useWorkoutStreakDates(now)
  const { ready, active, discoveryDismissed } = usePrivateStore()
  if (!ready || active || discoveryDismissed || workouts.length < MIN_WORKOUTS) return null
  const dismiss = () => void setPrivate({ discoveryDismissed: true })
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-5">
      <div>
        <h2 className="m-0 text-base font-bold">Suivre votre cycle ?</h2>
        <p className="mt-1 mb-0 text-sm leading-[1.45] text-text2">
          Notez vos règles, comprenez votre poids. Facultatif, et tout reste sur ce téléphone.
        </p>
      </div>
      <div className="flex gap-2.5">
        <Button variant="tonal" className="flex-1" asChild><Link to="/app/suivi" onClick={dismiss}>Découvrir</Link></Button>
        <Button variant="ghost" className="flex-1" onClick={dismiss}>Non merci</Button>
      </div>
    </section>
  )
}
