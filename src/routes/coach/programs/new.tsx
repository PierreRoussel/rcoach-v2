import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'

import { CoachClientCombobox } from '@/components/coach/CoachClientCombobox'
import { ProgramBuilderWorkspace } from '@/components/coach/ProgramBuilderWorkspace'
import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageHeader, Pill } from '@/design-system'
import { useCatalogSessionTemplates, useImportCatalogSessionTemplate } from '@/hooks/useCatalogSessionTemplates'
import { useCoachClients } from '@/hooks/useCoach'
import { useCreateCoachProgram } from '@/hooks/useCoachPrograms'
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import {
  PROGRAM_BUILDER_MAX_WIDTH_CLASS,
  PROGRAM_DURATION_PRESETS,
  resolveDurationWeeks,
  type ProgramDurationPresetId,
  type ProgramSessionRecord,
} from '@/lib/coach/program-builder'
import {
  buildProgramTemplateSnapshot,
  type ProgramTemplateSnapshot,
} from '@/lib/coach/program-snapshot'
import { GET_WORKOUT_TEMPLATE } from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/coach/programs/new')({
  validateSearch: (search: Record<string, unknown>): { editTemplate?: string } => {
    const editTemplate =
      typeof search.editTemplate === 'string' ? search.editTemplate : undefined
    return editTemplate ? { editTemplate } : {}
  },
  component: CoachProgramWizardPage,
})

type LocalProgramSession = ProgramSessionRecord & {
  template_snapshot: ProgramTemplateSnapshot
}

function CoachProgramWizardPage() {
  const navigate = useNavigate()
  const { editTemplate } = Route.useSearch()
  const { nhost } = useAuth()
  const { data: clients } = useCoachClients()
  const { data: templates = [] } = useWorkoutTemplates()
  const { data: catalogItems = [] } = useCatalogSessionTemplates()
  const importCatalog = useImportCatalogSessionTemplate()
  const createProgram = useCreateCoachProgram()

  const activeClients = useMemo(
    () => clients?.filter((client) => client.status === 'active' && client.athlete_id) ?? [],
    [clients],
  )
  const clientOptions = useMemo(
    () =>
      activeClients.map((client) => ({
        id: client.id,
        athleteId: client.athlete_id!,
        label: client.athlete?.display_name ?? client.invited_email ?? 'Client',
        secondary: client.athlete?.display_name ? client.invited_email : null,
      })),
    [activeClients],
  )

  const [name, setName] = useState('')
  const [athleteId, setAthleteId] = useState('')
  const [preset, setPreset] = useState<ProgramDurationPresetId>('3m')
  const [customWeeks, setCustomWeeks] = useState('8')
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [localSessions, setLocalSessions] = useState<LocalProgramSession[]>([])
  const [catalogBusySlug, setCatalogBusySlug] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const durationWeeks = resolveDurationWeeks(
    preset,
    preset === 'custom' ? Number.parseInt(customWeeks, 10) : undefined,
  )

  async function snapshotTemplate(templateId: string) {
    const templateData = await graphqlRequestWithLineEquipmentFallback<{
      workout_templates_by_pk: Parameters<typeof buildProgramTemplateSnapshot>[0] | null
    }>(nhost, GET_WORKOUT_TEMPLATE, { id: templateId })

    const template = templateData.workout_templates_by_pk
    if (!template) {
      throw new Error('Modèle introuvable.')
    }

    return buildProgramTemplateSnapshot(template)
  }

  async function handleAssign(weekIndex: number, dayOfWeek: number, templateId: string) {
    setError(null)

    try {
      const snapshot = await snapshotTemplate(templateId)
      const sortOrder = localSessions.filter(
        (session) =>
          session.week_index === weekIndex && session.day_of_week === dayOfWeek,
      ).length

      setLocalSessions((current) => [
        ...current,
        {
          id: `local-${weekIndex}-${dayOfWeek}-${sortOrder}-${templateId}`,
          week_index: weekIndex,
          day_of_week: dayOfWeek,
          workout_template_id: templateId,
          sort_order: sortOrder,
          template_snapshot: snapshot,
          time_local: null,
        },
      ])
    } catch (assignError) {
      setError(
        assignError instanceof Error
          ? assignError.message
          : 'Impossible d’ajouter la séance.',
      )
    }
  }

  async function handleImportCatalog(slug: string) {
    setCatalogBusySlug(slug)
    try {
      const created = await importCatalog.mutateAsync(slug)
      return created.id
    } finally {
      setCatalogBusySlug(null)
    }
  }

  async function handlePublish() {
    setError(null)

    if (!name.trim() || !athleteId) {
      setError('Nom et client requis.')
      return
    }

    if (localSessions.length === 0) {
      setError('Ajoutez au moins une séance au calendrier.')
      return
    }

    try {
      const program = await createProgram.mutateAsync({
        name: name.trim(),
        athleteId,
        durationWeeks,
        startDate,
        status: 'active',
        sessions: localSessions.map((session) => ({
          weekIndex: session.week_index,
          dayOfWeek: session.day_of_week,
          workoutTemplateId: session.workout_template_id,
          sortOrder: session.sort_order,
          templateSnapshot: session.template_snapshot,
          timeLocal: session.time_local,
        })),
      })

      await navigate({
        to: '/coach/programs/$programId',
        params: { programId: program.id },
        search: {},
      })
    } catch (publishError) {
      setError(
        publishError instanceof Error
          ? publishError.message
          : 'Publication impossible.',
      )
    }
  }

  return (
    <div className={cn(PROGRAM_BUILDER_MAX_WIDTH_CLASS, 'space-y-4')}>
      <Button variant="ghost" size="sm" asChild>
        <Link to="/coach/programs">
          <ArrowLeft className="size-4" />
          Programmes
        </Link>
      </Button>

      <PageHeader
        eyebrow="Coach"
        title="Nouveau programme"
        description="Bibliothèque, multi-mois et drag & drop — sans changer de page."
      />

      <div className="space-y-4 rounded-[20px] bg-surface p-5">
        <div className="space-y-2">
          <Label htmlFor="programName">Nom</Label>
          <Input
            id="programName"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Préparation force 12 semaines"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="athlete">Client</Label>
          <CoachClientCombobox
            id="athlete"
            clients={clientOptions}
            value={athleteId}
            onChange={setAthleteId}
            emptyLabel={
              clientOptions.length === 0
                ? 'Aucun client actif'
                : 'Aucun résultat'
            }
          />
        </div>

        <div className="space-y-2">
          <Label>Durée</Label>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(PROGRAM_DURATION_PRESETS) as Array<
              Exclude<ProgramDurationPresetId, 'custom'>
            >).map((id) => (
              <Button
                key={id}
                type="button"
                variant={preset === id ? 'pill' : 'soft'}
                size="sm"
                className="w-auto"
                onClick={() => setPreset(id)}
              >
                {PROGRAM_DURATION_PRESETS[id].label}
              </Button>
            ))}
            <Button
              type="button"
              variant={preset === 'custom' ? 'pill' : 'soft'}
              size="sm"
              className="w-auto"
              onClick={() => setPreset('custom')}
            >
              Personnalisée
            </Button>
          </div>
          {preset === 'custom' ? (
            <Input
              type="number"
              min={1}
              max={52}
              value={customWeeks}
              onChange={(event) => setCustomWeeks(event.target.value)}
              className="max-w-[120px]"
            />
          ) : (
            <Pill tone="default">{durationWeeks} semaine(s)</Pill>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="startDate">Date de début</Label>
          <Input
            id="startDate"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </div>
      </div>

      <ProgramBuilderWorkspace
        programName={name.trim() || 'Programme'}
        startDate={startDate}
        durationWeeks={durationWeeks}
        sessions={localSessions}
        templates={templates}
        catalogItems={catalogItems}
        pickerReturnTo={{
          to: '/coach/programs/new',
          search: editTemplate ? { editTemplate } : undefined,
        }}
        initialEditTemplateId={editTemplate}
        catalogBusySlug={catalogBusySlug}
        onAssign={handleAssign}
        onRemove={(sessionId) => {
          setLocalSessions((current) => current.filter((session) => session.id !== sessionId))
        }}
        onChangeTime={(sessionId, timeLocal) => {
          setLocalSessions((current) =>
            current.map((session) =>
              session.id === sessionId ? { ...session, time_local: timeLocal } : session,
            ),
          )
        }}
        onImportCatalog={handleImportCatalog}
        onTemplateDeleted={(templateId) => {
          setLocalSessions((current) =>
            current.filter((session) => session.workout_template_id !== templateId),
          )
        }}
      />

      {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}

      {/* Mobile: dock above CoachBottomNav so publishing stays in thumb reach (rule 31). */}
      <div className="sticky bottom-[calc(4.5rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] z-30 -mx-4 bg-background px-4 py-3 md:static md:mx-0 md:bg-transparent md:p-0">
        <Button
          variant="pill"
          className="w-full"
          disabled={createProgram.isPending}
          onClick={() => void handlePublish()}
        >
          {createProgram.isPending ? 'Publication…' : 'Publier le programme'}
        </Button>
      </div>
    </div>
  )
}
