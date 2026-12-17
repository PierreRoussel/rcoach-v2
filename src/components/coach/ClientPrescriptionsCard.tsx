import { Link } from '@tanstack/react-router'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'

import { Pill } from '@/design-system'
import { useCoachPrescriptionsList } from '@/hooks/useCoachPrescription'
import type { InsightWorkout } from '@/lib/coach/client-insights'
import { completedPrescriptions } from '@/lib/coach/client-insights'
import { clientPrescriptionRows } from '@/lib/coach/client-prescriptions'

/** Prescriptions du client avec lien vers l'éditeur (audit P1-03). */
export function ClientPrescriptionsCard({
  athleteId,
  workouts,
}: {
  athleteId: string
  workouts: InsightWorkout[]
}) {
  const { data: prescriptions = [], isLoading } = useCoachPrescriptionsList()
  const rows = clientPrescriptionRows(prescriptions, athleteId, completedPrescriptions(workouts))

  return (
    <section className="space-y-2 rounded-[20px] bg-surface p-5" data-testid="client-prescriptions">
      <h2 className="text-base font-bold">Prescriptions</h2>
      {isLoading ? <p className="text-sm text-text2">Chargement…</p> : null}
      {!isLoading && rows.length === 0 ? (
        <p className="text-sm text-text2">Aucune prescription pour ce client.</p>
      ) : null}
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-2 rounded-xl bg-surface2 px-3 py-2">
            <Link
              to="/coach/prescriptions/$prescriptionId"
              params={{ prescriptionId: row.id }}
              className="text-sm font-semibold underline-offset-2 hover:underline"
            >
              {row.title}
            </Link>
            {row.completedAt ? (
              <Pill tone="secondary">
                Réalisée le {format(new Date(row.completedAt), 'd MMM', { locale: fr })}
              </Pill>
            ) : (
              <Pill tone="default">À faire</Pill>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
