import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { parseISO } from 'date-fns'
import { ArrowLeft, CalendarDays, CalendarPlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

import { AthleteGreetingHeader } from '@/components/app/AthleteGreetingHeader'
import { PlanningClasses } from '@/components/group-class/PlanningClasses'
import { SegmentedChoice } from '@/components/group-class/SegmentedChoice'
import { WorkoutCalendarPanel } from '@/components/schedule/CalendarDayDetail'
import { PlanningStreakBar } from '@/components/schedule/PlanningStreakBar'
import { ScheduleDeployNotice } from '@/components/schedule/ScheduleDeployNotice'
import { ScheduledSessionRow } from '@/components/schedule/ScheduledSessionRow'
import {
  ScheduleSessionForm,
  type ScheduleFormValues,
} from '@/components/schedule/ScheduleSessionForm'
import { UpgradePrompt } from '@/components/subscription/PremiumGate'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ListSkeleton, PageHeader, QueryErrorState } from '@/design-system'
import { useMyProfile } from '@/hooks/useProfile'
import {
  useCreateScheduledSession,
  useDeleteScheduledSession,
  useScheduledSessions,
  useUpdateScheduledSession,
} from '@/hooks/useScheduledSessions'
import { useStartPlannedSession } from '@/hooks/useStartPlannedSession'
import { useEntitlement } from '@/hooks/useSubscription'
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import { useAuth } from '@/lib/nhost/AuthProvider'
import type { ScheduledSessionRecord } from '@/lib/graphql/operations'
import { resolveDisplayName } from '@/lib/profile/resolve-display-name'
import { movedPlannedLoads } from '@/lib/schedule/planned-loads'
import type { PlanningSearchParams } from '@/lib/schedule/planning-navigation'
import { resolveScheduleTitle } from '@/lib/schedule/resolve-schedule-title'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { FREE_ACTIVE_PROGRAMS } from '@/lib/subscription/entitlements'

export const Route = createFileRoute('/app/planning/')({
  validateSearch: (search: Record<string, unknown>): PlanningSearchParams => {
    const params: PlanningSearchParams = {}

    const date =
      typeof search.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.date)
        ? search.date
        : undefined

    if (date) {
      params.date = date
    }

    if (typeof search.templateId === 'string' && search.templateId.trim()) {
      params.templateId = search.templateId.trim()
    }

    if (typeof search.title === 'string' && search.title.trim()) {
      params.title = search.title.trim()
    }

    if (search.schedule === true || search.schedule === 'true' || search.schedule === '1') {
      params.schedule = true
    }

    if (search.filtre === 'cours') {
      params.filtre = 'cours'
    }

    return params
  },
  component: PlanningPage,
})

function PlanningPage() {
  const navigate = useNavigate({ from: Route.fullPath })
  const { user } = useAuth()
  const { data: profile } = useMyProfile()
  const displayName = resolveDisplayName(profile?.display_name, user ?? null) || null

  const {
    date: initialDateParam,
    templateId: initialTemplateId,
    title: initialTitle,
    schedule: openScheduleForm,
    filtre,
  } = Route.useSearch()
  const onlyClasses = filtre === 'cours'
  const initialDate = initialDateParam
    ? parseISO(`${initialDateParam}T12:00:00`)
    : undefined

  const {
    data: sessionsResult,
    isLoading: sessionsLoading,
    error: sessionsError,
    refetch: refetchSessions,
  } =
    useScheduledSessions({ includeInactive: true })
  const sessions = sessionsResult?.sessions ?? []
  const scheduleMissing = sessionsResult ? !sessionsResult.deployed : false
  const activeCount = sessions.filter((session) => session.is_active).length
  const { data: templates } = useWorkoutTemplates()
  const createSession = useCreateScheduledSession()
  const updateSession = useUpdateScheduledSession()
  const deleteSession = useDeleteScheduledSession()

  async function handleDeleteSession(session: ScheduledSessionRecord) {
    const confirmed = await requestConfirm({
      title: `Supprimer « ${session.title} » ?`,
      description:
        session.recurrence_type === 'once'
          ? 'Cette séance planifiée sera retirée de votre calendrier.'
          : 'Toutes les occurrences à venir de cette planification seront retirées de votre calendrier. Les séances déjà réalisées restent dans votre historique.',
      confirmLabel: 'Supprimer',
      destructive: true,
    })
    if (!confirmed) {
      return
    }

    try {
      await deleteSession.mutateAsync(session.id)
      toast('Planification supprimée.')
    } catch {
      toast.error('Suppression impossible. Réessayez.')
    }
  }
  const { startPlannedSession, isStarting } = useStartPlannedSession()
  const { entitled: hasUnlimitedPlanning } = useEntitlement('unlimited_planning')

  const [editing, setEditing] = useState<ScheduledSessionRecord | null>(null)
  const [showForm, setShowForm] = useState(Boolean((initialDate || openScheduleForm) && !onlyClasses))
  const [formDate, setFormDate] = useState<Date | undefined>(initialDate)
  const rulesSectionRef = useRef<HTMLElement>(null)

  function scrollToPlanningRules() {
    rulesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function openPlanForm(date: Date) {
    if (!hasUnlimitedPlanning && activeCount >= FREE_ACTIVE_PROGRAMS) {
      return
    }
    setEditing(null)
    setFormDate(date)
    setShowForm(true)
  }

  function closeForm() {
    setEditing(null)
    setShowForm(false)
    setFormDate(undefined)
    void navigate({ search: {}, replace: true, viewTransition: false })
  }

  async function handleSubmit(values: ScheduleFormValues) {
    const templateOptions = (templates ?? []).map((template) => ({
      id: template.id,
      name: template.name,
    }))
    const title = resolveScheduleTitle(
      {
        title: values.title,
        workoutTemplateId: values.workoutTemplateId,
        workoutTemplateIdB: values.workoutTemplateIdB,
        recurrenceType: values.recurrenceType,
      },
      templateOptions,
    )

    const isRecurring =
      values.recurrenceType === 'weekly' || values.recurrenceType === 'aba'

    const payload = {
      title,
      workout_template_id: values.workoutTemplateId,
      workout_template_id_b:
        values.recurrenceType === 'aba' ? values.workoutTemplateIdB : null,
      recurrence_type: values.recurrenceType,
      weekdays: isRecurring ? values.weekdays : null,
      scheduled_date:
        values.recurrenceType === 'once' ? values.scheduledDate : null,
      time_local: values.timeLocal ? `${values.timeLocal}:00` : null,
      start_date:
        values.recurrenceType === 'once'
          ? values.scheduledDate
          : values.startDate,
      end_date: values.endDate || null,
      is_active: true,
    }

    if (editing) {
      await updateSession.mutateAsync({
        id: editing.id,
        changes: {
          ...payload,
          ...movedPlannedLoads(editing, payload),
        },
      })
      closeForm()
      return
    }

    await createSession.mutateAsync(payload)
    closeForm()
  }

  return (
    <div className="space-y-4 pb-8">
      <AthleteGreetingHeader
        displayName={displayName}
        avatarUrl={profile?.avatar_url}
        isPremium={profile?.is_premium ?? false}
      />

      <Link
        to="/app"
        activeOptions={{ exact: true }}
        className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-foreground transition-transform duration-120 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
      >
        <ArrowLeft className="size-5" strokeWidth={1.75} aria-hidden />
        Accueil
      </Link>

      <PageHeader
        eyebrow="Planning"
        title="Mon calendrier"
        description="Séances, nutrition et régularité, tout au même endroit."
      />

      <SegmentedChoice
        onPage
        label="Séances affichées"
        value={onlyClasses ? 'classes' : 'all'}
        options={[
          { value: 'all', label: 'Tout' },
          { value: 'classes', label: 'Cours' },
        ]}
        onChange={(value) =>
          void navigate({
            search: value === 'classes' ? { filtre: 'cours' } : {},
            replace: true,
            viewTransition: false,
          })
        }
      />

      {scheduleMissing ? <ScheduleDeployNotice /> : null}

      {!onlyClasses && !hasUnlimitedPlanning && activeCount >= FREE_ACTIVE_PROGRAMS ? (
        <UpgradePrompt
          title="Programmes illimités"
          description={`Le plan Gratuit permet ${FREE_ACTIVE_PROGRAMS} programme actif. Passez en Premium pour planifier sans limite.`}
        />
      ) : null}

      {sessionsLoading ? (
        <ListSkeleton rows={1} label="Chargement du calendrier" />
      ) : null}

      {sessionsError && !scheduleMissing ? (
        <QueryErrorState
          error={sessionsError}
          fallbackMessage="Impossible de charger votre planification."
          onRetry={() => void refetchSessions()}
        />
      ) : null}

      <WorkoutCalendarPanel
        mode="full"
        initialSelectedDate={initialDate ?? new Date()}
        hideCalendarStreak
        onlyGroupClasses={onlyClasses}
        belowCalendar={
          onlyClasses ? undefined : (
            <PlanningStreakBar
              activePlanningCount={sessionsLoading ? undefined : activeCount}
              onPlanningClick={scrollToPlanningRules}
            />
          )
        }
        onStartPlanned={(occurrence) => void startPlannedSession(occurrence)}
        onPlanDate={onlyClasses ? undefined : openPlanForm}
        isStarting={isStarting}
      />

      {onlyClasses ? (
        <PlanningClasses />
      ) : (
        <Button
          type="button"
          variant="pill"
          onClick={() => {
            setEditing(null)
            setFormDate(undefined)
            setShowForm(true)
          }}
        >
          <CalendarPlus className="size-5" strokeWidth={1.75} />
          Planifier une séance
        </Button>
      )}

      <Dialog
        open={showForm}
        onOpenChange={(open) => {
          if (!open) {
            closeForm()
          }
        }}
      >
        <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto rounded-[20px] p-0 sm:max-w-lg">
          <DialogHeader className="border-b border-line px-5 py-4 text-left">
            <DialogTitle className="font-display font-black">
              {editing ? 'Modifier la planification' : 'Planifier une séance'}
            </DialogTitle>
            <DialogDescription>
              Ponctuelle, hebdomadaire ou alternance ABA — avec ou sans modèle.
            </DialogDescription>
          </DialogHeader>
          <div className="px-5 py-4">
            <ScheduleSessionForm
              key={`${editing?.id ?? 'new'}-${initialTemplateId ?? 'none'}-${initialTitle ?? ''}`}
              templates={(templates ?? []).map((template) => ({
                id: template.id,
                name: template.name,
              }))}
              initialDate={formDate}
              initialTemplateId={editing ? undefined : initialTemplateId}
              initialTitle={editing ? undefined : initialTitle}
              editing={editing}
              isPending={createSession.isPending || updateSession.isPending}
              onSubmit={handleSubmit}
              onCancel={closeForm}
            />
          </div>
        </DialogContent>
      </Dialog>

      {onlyClasses ? null : (
        <section
          ref={rulesSectionRef}
          aria-labelledby="planning-rules-heading"
          className="scroll-mt-20 space-y-4 rounded-[20px] bg-surface p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="planning-rules-heading"
                className="text-base font-bold text-foreground"
              >
                Planifications sport
              </h2>
              <p className="mt-1 text-sm leading-snug text-text2">
                Règles récurrentes ou séances ponctuelles, actives ou en pause.
              </p>
            </div>
            <Button
              type="button"
              variant="tonal"
              size="sm"
              className="h-11 shrink-0 rounded-[22px] px-4 text-sm font-bold"
              onClick={() => {
                setEditing(null)
                setFormDate(undefined)
                setShowForm(true)
              }}
            >
              <CalendarDays className="size-5" strokeWidth={1.75} />
              Ajouter
            </Button>
          </div>

          {sessions.length === 0 ? (
            <div className="rounded-2xl bg-surface2 px-5 py-8 text-center">
              <CalendarDays className="mx-auto mb-2 size-8 text-text3" />
              <p className="text-sm text-text2">
                Aucune séance planifiée. Créez une règle ou choisissez un jour dans le calendrier.
              </p>
              <Button
                type="button"
                variant="soft"
                size="sm"
                className="mt-3"
                onClick={() => {
                  setEditing(null)
                  setFormDate(undefined)
                  setShowForm(true)
                }}
              >
                <CalendarPlus className="size-4" />
                Créer une planification
              </Button>
            </div>
          ) : (
            <ul className="flex list-none flex-col gap-3 p-0">
              {sessions.map((session) => (
                <li key={session.id}>
                  <ScheduledSessionRow
                    session={session}
                    onEdit={() => {
                      setEditing(session)
                      setFormDate(undefined)
                      setShowForm(true)
                    }}
                    onToggleActive={(active) =>
                      void updateSession.mutateAsync({
                        id: session.id,
                        changes: { is_active: active },
                      })
                    }
                    onDelete={() => void handleDeleteSession(session)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
