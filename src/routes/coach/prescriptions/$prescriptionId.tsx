import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { CoachPrescriptionEditor } from '@/components/coach/CoachPrescriptionEditor'
import { CoachSessionExportPanel } from '@/components/coach/CoachSessionExportPanel'
import { Button } from '@/components/ui/button'
import { PageHeader, Pill } from '@/design-system'
import { useCoachPrescription } from '@/hooks/useCoachPrescription'

export const Route = createFileRoute('/coach/prescriptions/$prescriptionId')({
  component: CoachPrescriptionDetailPage,
})

function CoachPrescriptionDetailPage() {
  const { prescriptionId } = Route.useParams()
  const { data: prescription, isLoading, error } = useCoachPrescription(prescriptionId)

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Chargement…</p>
  }

  if (error || !prescription) {
    return (
      <p className="text-sm text-destructive">
        {error instanceof Error ? error.message : 'Prescription introuvable.'}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/coach/programs">
          <ArrowLeft className="size-4" />
          Programmes
        </Link>
      </Button>

      <PageHeader
        eyebrow="Prescription"
        title={prescription.title}
        description="Commentaires, illustrations et RPE cibles pour l’athlète."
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