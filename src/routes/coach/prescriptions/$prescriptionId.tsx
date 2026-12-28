import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { CoachDeadEnd } from '@/components/coach/CoachDeadEnd'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { CoachPageSkeleton } from '@/components/coach/CoachPageSkeleton'
import { CoachPrescriptionEditor } from '@/components/coach/CoachPrescriptionEditor'
import { CoachSessionExportPanel } from '@/components/coach/CoachSessionExportPanel'
import { Button } from '@/components/ui/button'
import { PageHeader, Pill } from '@/design-system'
import { useCoachPrescription } from '@/hooks/useCoachPrescription'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/coach/prescriptions/$prescriptionId')({
  component: CoachPrescriptionDetailPage,
})

function CoachPrescriptionDetailPage() {
  const { prescriptionId } = Route.useParams()
  const { data: prescription, isLoading, error } = useCoachPrescription(prescriptionId)

  if (isLoading) {
    return <CoachPageSkeleton variant="editor" />
  }

  if (error || !prescription) {
    return (
      <CoachDeadEnd to="/coach/programs" actionLabel="Retour aux programmes" tone="error">
        {describeActionError(error, 'Prescription introuvable.')}
      </CoachDeadEnd>
    )
  }

  return (
    <div className="space-y-4">
      <CoachPageTitle title={`${prescription.title} · Prescription`} />
      {/* Prescription assignée : on y arrive depuis la fiche du client, on y revient. */}
      <Button variant="tonal" size="sm" className="rounded-full" asChild>
        {prescription.athlete?.id ? (
          <Link to="/coach/clients/$athleteId" params={{ athleteId: prescription.athlete.id }}>
            <ArrowLeft className="size-4" />
            Fiche client
          </Link>
        ) : (
          <Link to="/coach/programs">
            <ArrowLeft className="size-4" />
            Programmes
          </Link>
        )}
      </Button>

      <PageHeader
        eyebrow="Prescription"
        title={prescription.title}
        description="Séries, charges et consignes que votre client retrouve dans sa séance."
      />

      <div className="flex flex-wrap items-center gap-2">
        {prescription.athlete?.display_name ? (
          <Pill tone="default">{prescription.athlete.display_name}</Pill>
        ) : (
          <Pill tone="default">Non assignée</Pill>
        )}
      </div>

      <CoachSessionExportPanel prescription={prescription} />
      <CoachPrescriptionEditor prescription={prescription} />
    </div>
  )
}