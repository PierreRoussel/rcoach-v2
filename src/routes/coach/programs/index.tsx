import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { CalendarCheck, ChevronRight, Dumbbell, FilePenLine, Plus, Users } from 'lucide-react'

import { CoachDeadEnd } from '@/components/coach/CoachDeadEnd'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { ProgramCreateTemplateDialog } from '@/components/coach/ProgramCreateTemplateDialog'
import { CoachTemplateEditorDialog } from '@/components/coach/programs-hub/CoachTemplateEditorDialog'
import { CoachTemplatesPanel } from '@/components/coach/programs-hub/CoachTemplatesPanel'
import { ImportPersonalTemplatesDialog } from '@/components/coach/programs-hub/ImportPersonalTemplatesDialog'
import { ProgramClientCard } from '@/components/coach/programs-hub/ProgramClientCard'
import { ProgramDraftRow } from '@/components/coach/programs-hub/ProgramDraftRow'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { NewBookingsCount } from '@/components/group-class/coach/NewBookingsCount'
import { PageHeader, StatCard } from '@/design-system'
import { useCoachClients, useCoachPrograms } from '@/hooks/useCoach'
import { useCoachProgramProgress } from '@/hooks/useCoachPrograms'
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import { isProgramsFirstRun, programsFirstRunCopy } from '@/lib/coach/coach-first-run'
import { countTemplateProgramUsage } from '@/lib/coach/coach-session-templates'
import { localTodayIso } from '@/lib/coach/program-builder'
import { buildProgramOverview } from '@/lib/coach/program-overview'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { describeActionError } from '@/lib/ui/query-error'

type CoachProgramsTab = 'programmes' | 'modeles'

type CoachProgramsSearch = { tab?: CoachProgramsTab; editTemplate?: string }

export const Route = createFileRoute('/coach/programs/')({
  validateSearch: (search: Record<string, unknown>): CoachProgramsSearch => {
    const tab = search.tab === 'modeles' ? 'modeles' : undefined
    const editTemplate =
      typeof search.editTemplate === 'string' ? search.editTemplate : undefined
    return {
      ...(tab ? { tab } : {}),
      ...(editTemplate ? { editTemplate } : {}),
    }
  },
  component: CoachProgramsPage,
})

function CoachProgramsPage() {
  const { tab = 'programmes', editTemplate } = Route.useSearch()
  const navigate = useNavigate({ from: '/coach/programs/' })
  const { user } = useAuth()
  const { data: allPrograms, isLoading, error } = useCoachPrograms()
  const templatesQuery = useWorkoutTemplates({ scope: 'coach' })
  const coachTemplates = templatesQuery.data ?? []

  const [createTemplateOpen, setCreateTemplateOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [finishedOpen, setFinishedOpen] = useState(false)

  // Un profil « both » lit aussi les programmes qu'un autre coach lui attribue.
  const programs = useMemo(
    () =>
      (allPrograms ?? []).filter(
        (program) => !program.coach_id || program.coach_id === user?.id,
      ),
    [allPrograms, user?.id],
  )
  const progressQuery = useCoachProgramProgress(
    programs.filter((program) => !program.is_template).map((program) => program.id),
  )
  const overview = useMemo(
    () => buildProgramOverview(programs, progressQuery.data ?? [], localTodayIso()),
    [programs, progressQuery.data],
  )
  const usage = useMemo(() => countTemplateProgramUsage(programs), [programs])
  const { data: clients } = useCoachClients()
  // Premier lancement : ni compteurs à zéro ni deux sections vides, une seule marche à suivre.
  const firstRun = isProgramsFirstRun({
    loading: isLoading || templatesQuery.isLoading,
    error: error ?? templatesQuery.error,
    programCount: programs.length,
    templateCount: coachTemplates.length,
  })
  const firstRunCopy = programsFirstRunCopy(
    (clients ?? []).some((client) => client.status === 'active'),
  )

  function setSearch(next: CoachProgramsSearch) {
    void navigate({ search: next, replace: true })
  }

  const pickerReturnTo = {
    to: '/coach/programs',
    search: { tab: 'modeles' satisfies CoachProgramsTab },
  }

  return (
    <div className="space-y-6">
      <CoachPageTitle title={'Programmes'} />
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <PageHeader
          eyebrow="Coach"
          title="Programmes"
          titleAction={<CoachHelpLink slug="programmes" label="construire un programme" />}
          description="Suivez les programmes de vos clients et préparez vos séances types."
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant="soft"
            className="h-12"
            onClick={() => {
              setSearch({ tab: 'modeles' })
              setCreateTemplateOpen(true)
            }}
          >
            <Dumbbell className="size-4" />
            Nouveau modèle de séance
          </Button>
          <Button variant="pill" className="h-12 w-full sm:w-auto sm:px-6" asChild>
            <Link to="/coach/programs/new" search={{}}>
              <Plus className="size-4" />
              Nouveau programme
            </Link>
          </Button>
        </div>
      </div>

      {/* Mobile : les cours n'ont pas d'onglet dans la barre du bas. */}
      <Link
        to="/coach/classes"
        className="flex min-h-16 items-center gap-3 rounded-[20px] bg-surface px-4 py-3 outline-none focus-visible:outline-3 focus-visible:outline-focus md:hidden"
      >
        <CalendarCheck className="size-5 shrink-0 text-accent-ui" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">Cours collectifs</span>
          <span className="block text-[13px] text-text2">Séances à places limitées, réservées avec un lien</span>
        </span>
        <NewBookingsCount className="bg-surface2" />
        <ChevronRight className="size-[18px] shrink-0 text-text2" aria-hidden />
      </Link>

      <div className={firstRun ? 'hidden' : 'grid grid-cols-2 gap-4 lg:grid-cols-4'}>
        <StatCard
          icon={<CalendarCheck className="size-4" />}
          value={String(overview.assigned.filter((item) => item.status === 'active').length)}
          label="En cours"
          sub={
            overview.assigned.some((item) => item.status === 'upcoming')
              ? `+ ${overview.assigned.filter((item) => item.status === 'upcoming').length} à venir`
              : undefined
          }
        />
        <StatCard
          icon={<Users className="size-4" />}
          value={String(overview.clientCount)}
          label="Clients suivis"
          tone="secondary"
        />
        <StatCard
          icon={<FilePenLine className="size-4" />}
          value={String(overview.unassigned.length)}
          label="Brouillons"
        />
        <StatCard
          icon={<Dumbbell className="size-4" />}
          value={String(coachTemplates.length)}
          label="Modèles de séance"
        />
      </div>

      <Tabs
        className="gap-6"
        value={tab}
        onValueChange={(value) =>
          setSearch(value === 'modeles' ? { tab: 'modeles' } : {})
        }
      >
        <TabsList className="grid h-auto w-full grid-cols-2 rounded-2xl bg-surface p-1 sm:w-[420px]">
          <TabsTrigger
            value="programmes"
            className="min-h-11 rounded-2xl py-2 text-sm font-semibold text-foreground data-[state=active]:bg-surface2 data-[state=active]:font-bold data-[state=active]:text-foreground dark:data-[state=active]:bg-surface2 dark:data-[state=active]:text-foreground"
          >
            Programmes
            <span className="ml-1.5 tabular-nums text-text2">{programs.length}</span>
          </TabsTrigger>
          <TabsTrigger
            value="modeles"
            className="min-h-11 rounded-2xl py-2 text-sm font-semibold text-foreground data-[state=active]:bg-surface2 data-[state=active]:font-bold data-[state=active]:text-foreground dark:data-[state=active]:bg-surface2 dark:data-[state=active]:text-foreground"
          >
            Modèles de séance
            <span className="ml-1.5 tabular-nums text-text2">{coachTemplates.length}</span>
          </TabsTrigger>
        </TabsList>

        {/* Panneaux d'onglets : `aria-controls` des onglets pointe vers un panneau réel. */}
        <TabsContent value="programmes">
          <div className="space-y-8">
            {isLoading ? <p className="text-sm text-text2">Chargement des programmes…</p> : null}
            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {describeActionError(error, 'Impossible de charger les programmes.')}
              </p>
            ) : null}

            {firstRun ? (
              <CoachDeadEnd
                onAction={() => {
                  setSearch({ tab: 'modeles' })
                  setCreateTemplateOpen(true)
                }}
                title={firstRunCopy.title}
                actionLabel={firstRunCopy.actionLabel}
                actionIcon={<Dumbbell className="size-4" />}
                help={{ slug: 'modeles-seance', label: 'créer un modèle de séance' }}
                testId="coach-programs-first-run"
              >
                {firstRunCopy.body}
              </CoachDeadEnd>
            ) : null}

            <section aria-labelledby="assigned-title" className="space-y-3" hidden={firstRun}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="assigned-title" className="text-base font-bold text-text">
                  Chez vos clients
                </h2>
                <span className="text-[13px] tabular-nums text-text2">
                  {overview.assigned.length} programme{overview.assigned.length > 1 ? 's' : ''}
                </span>
              </div>
              {!isLoading && overview.assigned.length === 0 ? (
                <div className="rounded-[20px] bg-surface p-6">
                  <p className="text-sm font-semibold text-text">
                    Aucun programme en cours chez un client.
                  </p>
                  <p className="mt-1 text-sm text-text2">
                    Créez un programme et choisissez le client dans l’en-tête de l’éditeur, ou
                    attribuez un brouillon ci-dessous.
                  </p>
                </div>
              ) : (
                <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {overview.assigned.map((item) => (
                    <li key={item.program.id}>
                      <ProgramClientCard item={item} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="drafts-title" className="space-y-3" hidden={firstRun}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="drafts-title" className="text-base font-bold text-text">
                  Brouillons à attribuer
                </h2>
                <span className="text-[13px] tabular-nums text-text2">
                  {overview.unassigned.length}
                </span>
              </div>
              <div className="rounded-[20px] bg-surface p-2">
                {overview.unassigned.length === 0 ? (
                  <p className="px-3 py-3 text-sm text-text2">
                    Aucun brouillon. Un programme publié sans client arrive ici.
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    {overview.unassigned.map((item) => (
                      <li key={item.program.id}>
                        <ProgramDraftRow item={item} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            {overview.finished.length > 0 ? (
              <Collapsible open={finishedOpen} onOpenChange={setFinishedOpen}>
                <section aria-labelledby="finished-title" className="space-y-3">
                  <CollapsibleTrigger asChild>
                    <button
                      type="button"
                      className="flex min-h-11 w-full items-baseline justify-between gap-3 text-left"
                    >
                      <h2 id="finished-title" className="text-base font-bold text-text">
                        Terminés
                      </h2>
                      <span className="text-[13px] font-semibold text-brand-accent">
                        {finishedOpen ? 'Masquer' : `Afficher (${overview.finished.length})`}
                      </span>
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <ul className="divide-y divide-line rounded-[20px] bg-surface p-2">
                      {overview.finished.map((item) => (
                        <li key={item.program.id}>
                          <ProgramDraftRow item={item} />
                        </li>
                      ))}
                    </ul>
                  </CollapsibleContent>
                </section>
              </Collapsible>
            ) : null}
          </div>
        </TabsContent>
        <TabsContent value="modeles">
          <CoachTemplatesPanel
            templates={coachTemplates}
            isLoading={templatesQuery.isLoading}
            error={templatesQuery.error}
            usage={usage}
            onOpen={(templateId) => setSearch({ tab: 'modeles', editTemplate: templateId })}
            onCreate={() => setCreateTemplateOpen(true)}
            onImportPersonal={() => setImportOpen(true)}
          />
        </TabsContent>
      </Tabs>

      <ProgramCreateTemplateDialog
        open={createTemplateOpen}
        onOpenChange={setCreateTemplateOpen}
        scope="coach"
        description="Composez la séance une fois : elle rejoint votre bibliothèque et se pose ensuite dans n’importe quel programme."
        pickerReturnTo={pickerReturnTo}
        onCreated={() => setSearch({ tab: 'modeles' })}
      />
      <CoachTemplateEditorDialog
        templateId={editTemplate ?? null}
        pickerReturnTo={pickerReturnTo}
        onClose={() => setSearch({ tab: 'modeles' })}
        onDuplicated={(templateId) => setSearch({ tab: 'modeles', editTemplate: templateId })}
      />
      <ImportPersonalTemplatesDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  )
}
