import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'

import { ProgramWeekCalendar } from '@/components/coach/ProgramWeekCalendar'
import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageHeader, Pill } from '@/design-system'
import { useCoachClients } from '@/hooks/useCoach'
import { useCreateCoachProgram } from '@/hooks/useCoachPrograms'
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import {
  PROGRAM_DURATION_PRESETS,
  resolveDurationWeeks,
  type ProgramDurationPresetId,
} from '@/lib/coach/program-builder'
import {
  buildProgramTemplateSnapshot,
  type ProgramTemplateSnapshot,
} from '@/lib/coach/program-snapshot'
import { GET_WORKOUT_TEMPLATE } from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { useAuth } from '@/lib/nhost/AuthProvider'

export const Route = createFileRoute('/coach/programs/new')({
  component: CoachProgramWizardPage,
})

type LocalProgramSession = {
  id: string
  week_index: number
  day_of_week: number
  workout_template_id: string
  sort_order: number
  template_snapshot: ProgramTemplateSnapshot
}

function CoachProgramWizardPage() {
  const navigate = useNavigate()
  const { nhost } = useAuth()
  const { data: clients } = useCoachClients()
  const { data: templates = [] } = useWorkoutTemplates()
  const createProgram = useCreateCoachProgram()

  const activeClients = useMemo(
    () => clients?.filter((client) => client.status === 'active' && client.athlete_id) ?? [],
    [clients],
  )

  const [name, setName] = useState('')
  const [athleteId, setAthleteId] = useState('')
  const [preset, setPreset] = useState<ProgramDurationPresetId>('3m')
  const [customWeeks, setCustomWeeks] = useState('8')
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [localSessions, setLocalSessions] = useState<LocalProgramSession[]>([])
  const [busySlot, setBusySlot] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const durationWeeks = resolveDurationWeeks(
    preset,
    preset === 'custom' ? Number.parseInt(customWeeks, 10) : undefined,
  )

  async function handleAssign(weekIndex: number, dayOfWeek: number, templateId: string) {
    setError(null)
    setBusySlot(`${weekIndex}-${dayOfWeek}`)

    try {
      const templateData = await graphqlRequestWithLineEquipmentFallback<{
        workout_templates_by_pk: Parameters<typeof buildProgramTemplateSnapshot>[0] | null
      }>(nhost, GET_WORKOUT_TEMPLATE, { id: templateId })

      const template = templateData.workout_templates_by_pk
      if (!template) {
        throw new Error('Modèle introuvable.')
      }

      const snapshot = buildProgramTemplateSnapshot(template)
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
        },
      ])
    } catch (assignError) {
      setError(
        assignError instanceof Error
          ? assignError.message
          : 'Impossible d’ajouter la séance.',
      )
    } finally {
      setBusySlot(null)
    }
  }

  function handleRemove(sessionId: string) {
    setLocalSessions((current) => current.filter((session) => session.id !== sessionId))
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
        })),
      })

      await navigate({
        to: '/coach/programs/$programId',
        params: { programId: program.id },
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
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/coach/programs">
          <ArrowLeft className="size-4" />
          Programmes
        </Link>
      </Button>

      <PageHeader
        eyebrow="Coach"
        title="Nouveau programme"
        description="Assignez des modèles de séance sur plusieurs semaines."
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
          <select
            id="athlete"
            className="h-12 w-full rounded-xl border border-line-strong bg-bg px-3 text-sm"
            value={athleteId}
            onChange={(event) => setAthleteId(event.target.value)}
          >
            <option value="">Sélectionner…</option>
            {activeClients.map((client) => (
              <option key={client.id} value={client.athlete_id!}>
                {client.athlete?.display_name ?? client.invited_email}
              </option>
            ))}
          </select>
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
                onClick={() => setPreset(id)}
              >
                {PROGRAM_DURATION_PRESETS[id].label}
              </Button>
            ))}
            <Button
              type="button"
              variant={preset === 'custom' ? 'pill' : 'soft'}
              size="sm"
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

      <ProgramWeekCalendar
        durationWeeks={durationWeeks}
        sessions={localSessions}
        templates={templates}
        onAssign={(weekIndex, dayOfWeek, templateId) => {
          void handleAssign(weekIndex, dayOfWeek, templateId)
        }}
        onRemove={handleRemove}
        busySlot={busySlot}
      />

      <Button
        variant="pill"
        className="w-full"
        disabled={createProgram.isPending}
        onClick={() => void handlePublish()}
      >
        {createProgram.isPending ? 'Publication…' : 'Publier le programme'}
      </Button>

      {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}
    </div>
  )
}