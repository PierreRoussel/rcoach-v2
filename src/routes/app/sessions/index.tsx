import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { subWeeks } from 'date-fns'
import { CalendarDays, Play, Plus, FileUp } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { AthleteEmptyState } from '@/components/app/AthleteEmptyState'
import { AthleteGreetingHeader } from '@/components/app/AthleteGreetingHeader'
import { PrescribedCoachPrograms } from '@/components/athlete/PrescribedCoachPrograms'
import { CatalogTemplatesTile } from '@/components/sessions/CatalogTemplatesTile'
import { SwipeableTabPanels } from '@/components/sessions/SwipeableTabPanels'
import { useTabPanelActive } from '@/components/sessions/tab-panel-active-context'
import { StatsDashboard } from '@/components/stats/StatsDashboard'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Card } from '@/components/ui/card'
import { WorkoutHistoryCard } from '@/components/workout/WorkoutHistoryCard'
import { TemplateLimitDialog } from '@/components/subscription/TemplateLimitDialog'
import { TemplateFrozenDialog } from '@/components/subscription/TemplateFrozenDialog'
import { UpgradePrompt } from '@/components/subscription/PremiumGate'
import {
  SessionNameDialog,
  type SessionNameDialogSessionConfig,
} from '@/components/workout/SessionNameDialog'
import { CoachPrescriptionsPanel } from '@/components/workout/CoachPrescriptionsPanel'
import { TemplateCatalogList } from '@/components/workout/TemplateCatalogList'
import { WorkoutSessionConflictDialog } from '@/components/workout/WorkoutSessionConflictDialog'
import { ListSkeleton, Pill, QueryErrorState } from '@/design-system'
import { SessionTemplateActionsDialog } from '@/components/workout/SessionTemplateActionsDialog'
import {
  DEFAULT_GLOBAL_REST_SECONDS,
  isGraphqlTemplatesMissingError,
  templateToDraft,
  useCreateEmptyWorkoutTemplate,
  useDeleteWorkoutTemplate,
  useDuplicateWorkoutTemplate,
  useWorkoutTemplates,
} from '@/hooks/useWorkoutTemplates'
import { useMyProfile } from '@/hooks/useProfile'
import { useActivitiesAvailable, useWorkoutActivities } from '@/hooks/useActivities'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { resolveDisplayName } from '@/lib/profile/resolve-display-name'
import { useEntitlement } from '@/hooks/useSubscription'
import { useFreeTemplateQuota } from '@/hooks/useFreeTemplateQuota'
import { useIntersectionObserver } from '@/hooks/useIntersectionObserver'
import { useScheduledSessions } from '@/hooks/useScheduledSessions'
import {
  HISTORY_WORKOUTS_INITIAL_PAGE_SIZE,
  HISTORY_WORKOUTS_LOAD_MORE_PAGE_SIZE,
  useMyWorkoutsInfinite,
} from '@/hooks/useWorkouts'
import { waitForDialogClose } from '@/lib/router/dialog-navigation'
import { buildNextOccurrenceByTemplateId } from '@/lib/schedule/expand-occurrences'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { confirmReplaceActiveWorkout } from '@/lib/workout/replace-active-workout'
import { templateExercisesToActive } from '@/lib/workout/template-mapper'
import { DEFAULT_EMOM_COUNTDOWN_SECONDS } from '@/lib/workout/emom-store'
import { toTemplateCreateError } from '@/lib/workout/template-create-errors'
import { FREE_HISTORY_WEEKS, FREE_WORKOUT_TEMPLATES } from '@/lib/subscription/entitlements'
import {
  countTemplateUsageFromWorkouts,
  rankTemplatesByUsage,
  resolveFrozenTemplateIds,
} from '@/lib/subscription/template-access'
import { useMyWorkouts } from '@/hooks/useWorkouts'
import {
  HISTORY_EMPTY_COPY,
  TEMPLATES_EMPTY_COPY,
  historyCountLabel,
  templateQuotaLabel,
} from '@/lib/app/athlete-first-run'

type SessionsSearch = {
  tab?: 'catalog' | 'history' | 'stats'
}

function parseSessionsTab(tab: unknown): SessionsSearch['tab'] {
  if (tab === 'history' || tab === 'stats') {
    return tab
  }

  return 'catalog'
}

export const Route = createFileRoute('/app/sessions/')({
  validateSearch: (search: Record<string, unknown>): SessionsSearch => ({
    tab: parseSessionsTab(search.tab),
  }),
  component: SessionsPage,
})

function SessionsPage() {
  const { tab } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const activeTab = tab ?? 'catalog'
  const { user } = useAuth()
  const { data: profile } = useMyProfile()
  const displayName = resolveDisplayName(profile?.display_name, user ?? null) || null

  const tabs = useMemo(
    () => [
      { id: 'catalog' as const, label: 'Catalogue', panel: <CatalogTab /> },
      { id: 'history' as const, label: 'Historique', panel: <HistoryTab /> },
      { id: 'stats' as const, label: 'Stats', panel: <StatsDashboard /> },
    ],
    [],
  )

  const handleTabChange = useCallback(
    (nextTab: 'catalog' | 'history' | 'stats') => {
      void navigate({
        search: { tab: nextTab },
        replace: true,
        viewTransition: false,
      })
    },
    [navigate],
  )

  return (
    <div className="space-y-4">
      <AthleteGreetingHeader
        displayName={displayName}
        avatarUrl={profile?.avatar_url}
        isPremium={profile?.is_premium ?? false}
      />
      <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
        Séances
      </h1>
      <SwipeableTabPanels
        value={activeTab}
        onChange={handleTabChange}
        tabs={tabs}
      />
    </div>
  )
}

function CatalogTab() {
  const navigate = useNavigate()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [limitDialogOpen, setLimitDialogOpen] = useState(false)
  const [frozenDialogOpen, setFrozenDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [actionsDialogOpen, setActionsDialogOpen] = useState(false)
  const [pendingDeleteTemplate, setPendingDeleteTemplate] = useState<
    NonNullable<ReturnType<typeof useWorkoutTemplates>['data']>[number] | null
  >(null)
  const [pendingActionsTemplate, setPendingActionsTemplate] = useState<
    NonNullable<ReturnType<typeof useWorkoutTemplates>['data']>[number] | null
  >(null)
  const [conflictOpen, setConflictOpen] = useState(false)
  const [pendingTemplate, setPendingTemplate] = useState<
    NonNullable<ReturnType<typeof useWorkoutTemplates>['data']>[number] | null
  >(null)
  const [isStartingTemplate, setIsStartingTemplate] = useState(false)
  const startedAt = useActiveWorkoutStore((state) => state.startedAt)
  const currentSessionTitle = useActiveWorkoutStore((state) => state.title)
  const cancelWorkout = useActiveWorkoutStore((state) => state.cancelWorkout)
  const startWorkoutFromTemplate = useActiveWorkoutStore(
    (state) => state.startWorkoutFromTemplate,
  )
  const { data: templates, isLoading, error, refetch: refetchTemplates } = useWorkoutTemplates()
  const { data: workouts = [] } = useMyWorkouts()
  const { entitled: hasUnlimitedTemplates, isPremium } = useEntitlement('unlimited_templates')
  const { data: scheduledResult } = useScheduledSessions()
  const deleteTemplate = useDeleteWorkoutTemplate()
  const duplicateTemplate = useDuplicateWorkoutTemplate()
  const createEmpty = useCreateEmptyWorkoutTemplate()

  const frozenTemplateIds = useMemo(() => {
    if (!templates) {
      return new Set<string>()
    }

    const usage = countTemplateUsageFromWorkouts(workouts)
    const ranked = rankTemplatesByUsage(templates, usage)
    return resolveFrozenTemplateIds(ranked, isPremium)
  }, [isPremium, templates, workouts])

  const { atTemplateLimit, quotaUsed } = useFreeTemplateQuota()
  const quotaLabel = templateQuotaLabel({
    unlimited: hasUnlimitedTemplates,
    used: quotaUsed,
    max: FREE_WORKOUT_TEMPLATES,
    frozen: frozenTemplateIds.size,
  })

  const nextOccurrenceByTemplateId = useMemo(
    () => buildNextOccurrenceByTemplateId(scheduledResult?.sessions ?? []),
    [scheduledResult?.sessions],
  )

  const activitiesAvailable = useActivitiesAvailable()
  const templatesMissing = isGraphqlTemplatesMissingError(error)

  async function handleCreate(name: string, sessionConfig?: SessionNameDialogSessionConfig) {
    if (atTemplateLimit) {
      return
    }

    let template: Awaited<ReturnType<typeof createEmpty.mutateAsync>>
    try {
      template = await createEmpty.mutateAsync({
        name,
        sessionMode: sessionConfig?.sessionMode,
        emomIntervalSeconds: sessionConfig?.emomIntervalSeconds,
        emomTotalMinutes: sessionConfig?.emomTotalMinutes,
      })
    } catch (error) {
      const createError = toTemplateCreateError(error)
      if (createError.capReached) {
        setDialogOpen(false)
        setLimitDialogOpen(true)
        return
      }
      throw createError
    }

    setDialogOpen(false)
    await waitForDialogClose()

    await navigate({
      to: '/app/sessions/$templateId',
      params: { templateId: template.id },
      viewTransition: false,
    })
  }

  async function handleStart(template: NonNullable<typeof templates>[number]) {
    // La musculation en cours a déjà sa propre question (WorkoutSessionConflictDialog).
    if (!(await confirmReplaceActiveWorkout())) return
    const draft = templateToDraft(template)
    await startWorkoutFromTemplate(
      template.name,
      templateExercisesToActive(draft.exercises, draft.sessionMode),
      DEFAULT_GLOBAL_REST_SECONDS,
      template.id,
      {
        sessionMode: draft.sessionMode,
        emom:
          draft.sessionMode === 'emom'
            ? {
                intervalSeconds: draft.emomIntervalSeconds,
                totalMinutes: draft.emomTotalMinutes,
                countdownSeconds: DEFAULT_EMOM_COUNTDOWN_SECONDS,
              }
            : undefined,
      },
    )
    await navigate({ to: '/app/workout/active' })
  }

  function requestStart(template: NonNullable<typeof templates>[number]) {
    if (frozenTemplateIds.has(template.id)) {
      setFrozenDialogOpen(true)
      return
    }

    if (startedAt) {
      setPendingTemplate(template)
      setConflictOpen(true)
      return
    }

    void handleStart(template)
  }

  async function handleAbandonAndStart() {
    if (!pendingTemplate) {
      return
    }

    const template = pendingTemplate
    setIsStartingTemplate(true)

    try {
      setConflictOpen(false)
      setPendingTemplate(null)
      await cancelWorkout()
      await handleStart(template)
    } finally {
      setIsStartingTemplate(false)
    }
  }

  function handleResumeCurrentSession() {
    setConflictOpen(false)
    setPendingTemplate(null)
    void navigate({ to: '/app/workout/active' })
  }

  function handleConflictOpenChange(open: boolean) {
    setConflictOpen(open)
    if (!open) {
      setPendingTemplate(null)
    }
  }

  function requestNewTemplate() {
    if (atTemplateLimit) {
      setLimitDialogOpen(true)
      return
    }

    setDialogOpen(true)
  }

  function requestDeleteTemplate(templateId: string) {
    const template = templates?.find((entry) => entry.id === templateId)
    if (!template) {
      return
    }

    setPendingDeleteTemplate(template)
    setDeleteDialogOpen(true)
  }

  function requestTemplateActions(
    template: NonNullable<ReturnType<typeof useWorkoutTemplates>['data']>[number],
  ) {
    setPendingActionsTemplate(template)
    setActionsDialogOpen(true)
  }

  function handleActionsDialogOpenChange(open: boolean) {
    setActionsDialogOpen(open)
    if (!open) {
      setPendingActionsTemplate(null)
    }
  }

  function handleDeleteDialogOpenChange(open: boolean) {
    setDeleteDialogOpen(open)
    if (!open) {
      setPendingDeleteTemplate(null)
    }
  }

  async function handleConfirmDeleteTemplate() {
    if (!pendingDeleteTemplate) {
      return
    }

    await deleteTemplate.mutateAsync(pendingDeleteTemplate.id)
    handleDeleteDialogOpenChange(false)
  }

  async function handleDuplicateFromActions() {
    if (!pendingActionsTemplate) {
      return
    }

    if (atTemplateLimit) {
      handleActionsDialogOpenChange(false)
      setLimitDialogOpen(true)
      return
    }

    let created: Awaited<ReturnType<typeof duplicateTemplate.mutateAsync>>
    try {
      created = await duplicateTemplate.mutateAsync(pendingActionsTemplate)
    } catch (error) {
      const createError = toTemplateCreateError(error)
      if (createError.capReached) {
        handleActionsDialogOpenChange(false)
        setLimitDialogOpen(true)
        return
      }
      throw createError
    }
    handleActionsDialogOpenChange(false)
    await waitForDialogClose()
    await navigate({
      to: '/app/sessions/$templateId',
      params: { templateId: created.id },
      viewTransition: false,
    })
  }

  function handleDeleteFromActions() {
    if (!pendingActionsTemplate) {
      return
    }

    const template = pendingActionsTemplate
    const isFrozen = frozenTemplateIds.has(template.id)
    handleActionsDialogOpenChange(false)
    window.requestAnimationFrame(() => {
      if (isFrozen) {
        setFrozenDialogOpen(true)
        return
      }

      setPendingDeleteTemplate(template)
      setDeleteDialogOpen(true)
    })
  }

  return (
    <div className="space-y-4">
      <WorkoutSessionConflictDialog
        open={conflictOpen}
        onOpenChange={handleConflictOpenChange}
        currentSessionTitle={currentSessionTitle}
        nextSessionLabel={pendingTemplate?.name ?? 'cette séance'}
        onResume={handleResumeCurrentSession}
        onAbandonAndStart={() => void handleAbandonAndStart()}
        isPending={isStartingTemplate}
      />
      <TemplateLimitDialog open={limitDialogOpen} onOpenChange={setLimitDialogOpen} />
      <TemplateFrozenDialog open={frozenDialogOpen} onOpenChange={setFrozenDialogOpen} />
      <SessionNameDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConfirm={handleCreate}
        isPending={createEmpty.isPending}
        showSessionMode
        description="Donnez un nom et choisissez le type de séance avant de sélectionner les exercices."
        quotaRecap={
          !hasUnlimitedTemplates
            ? { current: quotaUsed, max: FREE_WORKOUT_TEMPLATES }
            : undefined
        }
      />
      <SessionTemplateActionsDialog
        open={actionsDialogOpen}
        onOpenChange={handleActionsDialogOpenChange}
        templateName={pendingActionsTemplate?.name ?? 'Cette séance'}
        onDuplicate={() => void handleDuplicateFromActions()}
        onDelete={handleDeleteFromActions}
        isDuplicating={duplicateTemplate.isPending}
      />
      <AlertDialog open={deleteDialogOpen} onOpenChange={handleDeleteDialogOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce modèle ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {pendingDeleteTemplate?.name ?? 'Ce modèle'} » sera définitivement supprimé.
              Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTemplate.isPending}>
              Annuler
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteTemplate.isPending}
              onClick={() => void handleConfirmDeleteTemplate()}
            >
              {deleteTemplate.isPending ? 'Suppression…' : 'Supprimer'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Button variant="pill" asChild>
        <Link to="/app/workout/active">
          <Play className="size-5" />
          Démarrer une séance
        </Link>
      </Button>
      {activitiesAvailable ? (
        <Button variant="tonal" className="w-full" asChild>
          <Link to="/app/sport">Course, yoga, padel… un autre sport</Link>
        </Button>
      ) : null}
      <PrescribedCoachPrograms />
      <Card className="gap-0 overflow-hidden">
        <div className="flex items-center justify-between gap-4 p-5">
          <div className="min-w-0">
            <h2 className="text-base font-bold">Mes modèles</h2>
            <p className="text-sm text-text2">
              Prêtes à démarrer.
              {quotaLabel ? ` ${quotaLabel}` : null}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="soft" size="sm" asChild>
              <Link to="/app/sessions/import" data-testid="sessions-import-entry">
                <FileUp className="size-4" />
                Importer
              </Link>
            </Button>
            <Button
              variant="soft"
              size="sm"
              className="shrink-0"
              onClick={requestNewTemplate}
            >
              <Plus className="size-4" />
              Nouveau
            </Button>
          </div>
        </div>
        <div>
          {isLoading ? (
            <ListSkeleton variant="rows" rows={3} label="Chargement des séances" className="pb-2" />
          ) : null}
          {error ? (
            <div className="mx-5 mb-5 space-y-2">
              <QueryErrorState
                error={error}
                fallbackMessage="Impossible de charger vos séances."
                onRetry={() => void refetchTemplates()}
                className="bg-surface2"
              />
              {templatesMissing ? (
                <p className="px-1 text-sm text-text2">
                  Backend non à jour — redéployez Nhost (migrations workout_templates)
                  puis relancez l&apos;application.
                </p>
              ) : null}
            </div>
          ) : null}
          {!isLoading && !error && templates?.length === 0 ? (
            <AthleteEmptyState
              title={TEMPLATES_EMPTY_COPY.title}
              help={{ slug: 'seance-active', label: 'faire une séance' }}
              className="mx-5 mb-5"
              testId="sessions-templates-empty"
              actions={
                <Button variant="soft" className="bg-surface" onClick={requestNewTemplate}>
                  <Plus className="size-4" aria-hidden />
                  Créer une séance
                </Button>
              }
            >
              {TEMPLATES_EMPTY_COPY.body}
            </AthleteEmptyState>
          ) : null}
          <CoachPrescriptionsPanel className="rounded-[20px] p-5" />
          {templates && templates.length > 0 ? (
            <TemplateCatalogList
              templates={templates}
              scheduledSessions={scheduledResult?.sessions ?? []}
              nextOccurrenceByTemplateId={nextOccurrenceByTemplateId}
              frozenTemplateIds={frozenTemplateIds}
              onStart={requestStart}
              onFrozenTap={() => setFrozenDialogOpen(true)}
              onDelete={requestDeleteTemplate}
              onOpenActions={requestTemplateActions}
              isDeleting={deleteTemplate.isPending}
            />
          ) : null}
        </div>
      </Card>
      <CatalogTemplatesTile />
      <Card className="p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-bold">Planning</h2>
            <p className="text-sm text-text2">Vos séances prévues.</p>
          </div>
          <Button variant="soft" size="sm" className="shrink-0" asChild>
            <Link to="/app/planning">
              <CalendarDays className="size-4" />
              Ouvrir
            </Link>
          </Button>
        </div>
      </Card>
    </div>
  )
}

function HistoryTab() {
  const isActive = useTabPanelActive()
  const {
    data,
    isLoading,
    error,
    refetch: refetchHistory,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useMyWorkoutsInfinite({
    initialPageSize: HISTORY_WORKOUTS_INITIAL_PAGE_SIZE,
    pageSize: HISTORY_WORKOUTS_LOAD_MORE_PAGE_SIZE,
  })
  const { data: profile } = useMyProfile()
  const { entitled: hasUnlimitedHistory } = useEntitlement('unlimited_history')
  const { targetRef, isIntersecting } = useIntersectionObserver({
    enabled: isActive && Boolean(hasNextPage) && !isFetchingNextPage,
  })

  const workouts = useMemo(() => {
    const all = data?.pages.flatMap((page) => page.workouts) ?? []
    if (hasUnlimitedHistory) {
      return all
    }

    const cutoff = subWeeks(new Date(), FREE_HISTORY_WEEKS).toISOString()
    return all.filter((workout) => workout.started_at >= cutoff)
  }, [data, hasUnlimitedHistory])
  // Seules les séances sans exercice peuvent être un autre sport.
  const { byWorkout: activities } = useWorkoutActivities(
    useMemo(
      () => workouts.filter((workout) => workout.workout_exercises.length === 0).map((workout) => workout.id),
      [workouts],
    ),
  )
  const loadedCount = workouts.length
  const countLabel = historyCountLabel(loadedCount, Boolean(hasNextPage))
  const hasHiddenHistory =
    !hasUnlimitedHistory &&
    (data?.pages.flatMap((page) => page.workouts) ?? []).length > workouts.length

  useEffect(() => {
    if (!isActive || !isIntersecting || !hasNextPage || isFetchingNextPage) {
      return
    }

    void fetchNextPage()
  }, [fetchNextPage, hasNextPage, isActive, isFetchingNextPage, isIntersecting])

  return (
    <Card className="gap-0 overflow-hidden">
      <div className="flex items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <h2 className="text-base font-bold">Historique</h2>
          <p className="text-sm text-text2">Séances terminées.</p>
        </div>
        {countLabel ? (
          <Pill className="shrink-0 bg-surface2 text-text2" data-testid="sessions-history-count">
            <CalendarDays className="size-3" aria-hidden />
            {countLabel}
          </Pill>
        ) : null}
      </div>
      <div>
        {hasHiddenHistory ? (
          <div className="px-5 pb-5">
            <UpgradePrompt
              title="Historique illimité"
              description={`Le plan Gratuit affiche les ${FREE_HISTORY_WEEKS} dernières semaines. Passez en Premium pour tout voir.`}
            />
          </div>
        ) : null}
        {isLoading ? (
          <ListSkeleton variant="rows" rows={4} label="Chargement de l’historique" className="pb-2" />
        ) : null}
        {error ? (
          <QueryErrorState
            error={error}
            fallbackMessage="Impossible de charger l’historique."
            onRetry={() => void refetchHistory()}
            className="mx-5 mb-5 bg-surface2"
          />
        ) : null}
        {!isLoading && !error && workouts.length === 0 ? (
          <AthleteEmptyState
            title={HISTORY_EMPTY_COPY.title}
            help={{ slug: 'historique-records', label: 'historique et records' }}
            className="mx-5 mb-5"
            testId="sessions-history-empty"
            actions={
              <>
                <Button variant="pill" asChild>
                  <Link to="/app/workout/active">
                    <Play className="size-5" aria-hidden />
                    Démarrer une séance
                  </Link>
                </Button>
                <Button variant="soft" className="bg-surface" asChild>
                  <Link to="/app/import">
                    <FileUp className="size-4" aria-hidden />
                    Importer depuis Hevy ou Strong
                  </Link>
                </Button>
              </>
            }
          >
            {HISTORY_EMPTY_COPY.body}
          </AthleteEmptyState>
        ) : null}
        <ul className="divide-y divide-line border-t border-line">
          {workouts.map((workout) => (
            <li key={workout.id}>
              <WorkoutHistoryCard
                workout={workout}
                profile={profile}
                allWorkouts={workouts}
                activity={activities.get(workout.id)}
                variant="embedded"
              />
            </li>
          ))}
        </ul>
        {hasNextPage ? (
          <div ref={targetRef} className="border-t border-line px-5 py-4 text-center">
            {isFetchingNextPage ? (
              <p className="text-sm text-text2">Chargement…</p>
            ) : (
              <p className="text-xs text-text2">
                {loadedCount} séance{loadedCount > 1 ? 's' : ''} affichée
                {loadedCount > 1 ? 's' : ''}
                {hasNextPage ? ' — faites défiler pour en voir plus' : ''}
              </p>
            )}
          </div>
        ) : null}
      </div>
    </Card>
  )
}
