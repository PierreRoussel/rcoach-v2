import { Link, useNavigate } from '@tanstack/react-router'
import { Archive, ClipboardList, FilePlus2 } from 'lucide-react'
import { useState } from 'react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useUpdateCoachClientStatus } from '@/hooks/useCoach'
import { useCreateCoachPrescriptionFromTemplate } from '@/hooks/useCoachPrescription'
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'

type CoachClientActionsProps = {
  athleteId: string
  /** Ligne coach_clients (archivage). */
  clientLinkId: string | null
  clientName: string
}

/** Actions de la fiche client (audit P1-02) : programme, prescription, archivage. */
export function CoachClientActions({ athleteId, clientLinkId, clientName }: CoachClientActionsProps) {
  const navigate = useNavigate()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { data: templates = [], isLoading: templatesLoading } = useWorkoutTemplates({ scope: 'coach' })
  const createPrescription = useCreateCoachPrescriptionFromTemplate()
  const updateStatus = useUpdateCoachClientStatus()

  async function createFromTemplate(templateId: string) {
    const template = templates.find((item) => item.id === templateId)
    if (!template) return
    setError(null)
    try {
      const created = await createPrescription.mutateAsync({
        template,
        title: template.name,
        athleteId,
      })
      setPickerOpen(false)
      await navigate({
        to: '/coach/prescriptions/$prescriptionId',
        params: { prescriptionId: created.id },
      })
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Création impossible.')
    }
  }

  async function archive() {
    if (!clientLinkId) return
    setError(null)
    try {
      await updateStatus.mutateAsync({ id: clientLinkId, status: 'archived' })
      await navigate({ to: '/coach/clients' })
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : 'Archivage impossible.')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="coach-client-actions">
      <Button variant="define" size="sm" asChild>
        <Link to="/coach/programs/new" search={{ athlete: athleteId }}>
          <ClipboardList className="size-4" />
          Assigner un programme
        </Link>
      </Button>
      <Button type="button" variant="soft" size="sm" onClick={() => setPickerOpen(true)}>
        <FilePlus2 className="size-4" />
        Nouvelle prescription
      </Button>
      {clientLinkId ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => setArchiveOpen(true)}>
          <Archive className="size-4" />
          Archiver
        </Button>
      ) : null}
      {error ? <p className="w-full text-sm text-destructive">{error}</p> : null}

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouvelle prescription pour {clientName}</DialogTitle>
            <DialogDescription>
              Choisissez un modèle de votre bibliothèque coach : il sera copié puis modifiable.
            </DialogDescription>
          </DialogHeader>
          {templatesLoading ? <p className="text-sm text-text2">Chargement…</p> : null}
          {!templatesLoading && templates.length === 0 ? (
            <p className="text-sm text-text2">
              Aucun modèle coach. Créez-en un depuis{' '}
              <Link to="/coach/programs" className="underline">
                Programmes
              </Link>
              .
            </p>
          ) : null}
          <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
            {templates.map((template) => (
              <li key={template.id}>
                <Button
                  type="button"
                  variant="tonal"
                  className="w-full justify-start"
                  disabled={createPrescription.isPending}
                  onClick={() => void createFromTemplate(template.id)}
                >
                  {template.name}
                </Button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <AlertDialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archiver {clientName} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Vous n’aurez plus accès à ses séances et son programme en cours sera clôturé.
              Vous pourrez le réinviter depuis la liste des clients.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction onClick={() => void archive()}>Archiver</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
