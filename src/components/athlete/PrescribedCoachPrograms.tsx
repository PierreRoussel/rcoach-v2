import { useMemo, useState } from 'react'
import { Check, ChevronDown, Lock, Play } from 'lucide-react'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { Pill } from '@/design-system'
import {
  useAssignedCoachPrograms,
  useCoachProgramProgress,
} from '@/hooks/useCoachPrograms'
import { useStartPrescribedSession } from '@/hooks/useStartPrescribedSession'
import {
  buildCoachSessionGroups,
  formatPrescribedSet,
  type CoachSessionGroup,
  type CoachSessionItem,
} from '@/lib/athlete/coach-sessions'
import { parseProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { normalizeAvatarUrl } from '@/lib/profile/avatar-url'
import { cn } from '@/lib/utils'

/** Séances prescrites par coach : liste datée, lecture seule (seul « Démarrer »). */
export function PrescribedCoachPrograms() {
  const { data: programs, isLoading, error, refetch, isRefetching } = useAssignedCoachPrograms()
  const programIds = useMemo(() => (programs ?? []).map((p) => p.id), [programs])
  const { data: doneWorkouts } = useCoachProgramProgress(programIds)
  const { startPrescribedSession, isStarting } = useStartPrescribedSession()
  const [preview, setPreview] = useState<CoachSessionItem | null>(null)

  const groups = useMemo(() => {
    const doneIds = new Set(
      (doneWorkouts ?? []).flatMap((w) => (w.program_session_id ? [w.program_session_id] : [])),
    )
    return buildCoachSessionGroups(programs ?? [], doneIds, new Date())
  }, [programs, doneWorkouts])

  if (isLoading) {
    return <p className="text-sm text-text2">Chargement du plan coach…</p>
  }
  if (error) {
    // P2-06 : l'erreur n'est plus avalée.
    return (
      <section className="space-y-2 rounded-[20px] bg-surface p-5" role="alert">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Plan coach
        </p>
        <h2 className="text-base font-bold">Mes séances coach</h2>
        <p className="text-sm text-text2">Impossible de charger le plan de votre coach.</p>
        <Button
          type="button"
          variant="soft"
          size="sm"
          disabled={isRefetching}
          onClick={() => void refetch()}
        >
          Réessayer
        </Button>
      </section>
    )
  }

  if (groups.length === 0) {
    return null
  }

  const showCoachHeader = groups.length > 1

  return (
    <section className="space-y-3" data-testid="coach-sessions">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Plan coach
        </p>
        <h2 className="text-base font-bold">Mes séances coach</h2>
      </div>
      {groups.map((group) => (
        <CoachGroupCard
          key={group.coachId}
          group={group}
          showHeader={showCoachHeader}
          onOpen={setPreview}
        />
      ))}
      <SessionPreviewDrawer
        item={preview}
        isStarting={isStarting}
        onClose={() => setPreview(null)}
        onStart={(item) => {
          setPreview(null)
          void startPrescribedSession(item.program, item.session)
        }}
      />
    </section>
  )
}

function CoachGroupCard({
  group,
  showHeader,
  onOpen,
}: {
  group: CoachSessionGroup
  showHeader: boolean
  onOpen: (item: CoachSessionItem) => void
}) {
  const [showAll, setShowAll] = useState(false)
  const items = showAll ? group.all : group.visible
  const hasMore = group.all.length > group.visible.length
  const coachAvatarUrl = normalizeAvatarUrl(group.coachAvatarUrl)

  return (
    <div className="overflow-hidden rounded-[20px] bg-surface" data-testid="coach-sessions-group">
      {showHeader ? (
        <div className="flex items-center gap-3 px-5 pt-4">
          <Avatar className="size-8">
            {coachAvatarUrl ? <AvatarImage src={coachAvatarUrl} alt="" /> : null}
            <AvatarFallback>{group.coachName.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <p className="font-display text-sm font-bold">{group.coachName}</p>
        </div>
      ) : null}
      {items.length === 0 ? (
        <p className="px-5 py-4 text-sm text-text2">Aucune séance prévue cette semaine.</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.session.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
                onClick={() => onOpen(item)}
                data-testid="coach-session-row"
              >
                <div className="min-w-0">
                  <p className="truncate text-base font-bold">{item.title}</p>
                  <p className="truncate text-[13px] text-text2">{item.subtitle}</p>
                </div>
                <StatusPill item={item} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {hasMore || showAll ? (
        <button
          type="button"
          className="w-full border-t border-line px-5 py-3 text-sm font-semibold text-brand-accent"
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? 'Voir moins' : 'Voir tout le programme'}
        </button>
      ) : null}
      {group.finishedPrograms.length > 0 ? (
        <details className="border-t border-line px-5 py-3 text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-1 text-text2">
            <ChevronDown className="size-4" />
            Programmes terminés ({group.finishedPrograms.length})
          </summary>
          <ul className="mt-2 space-y-1">
            {group.finishedPrograms.map((p) => (
              <li key={p.id} className="flex items-center gap-2 text-text2">
                <Lock className="size-3.5" />
                {p.name}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  )
}

function StatusPill({ item }: { item: CoachSessionItem }) {
  const tone =
    item.status === 'today' ? 'solid-accent' : item.status === 'overdue' ? 'streak' : 'default'
  return (
    <Pill
      tone={tone}
      className={cn('shrink-0 text-xs font-semibold', item.status === 'upcoming' && 'text-text2')}
    >
      {item.status === 'done' ? <Check className="size-3.5" /> : null}
      {item.dueLabel}
    </Pill>
  )
}

function SessionPreviewDrawer({
  item,
  isStarting,
  onClose,
  onStart,
}: {
  item: CoachSessionItem | null
  isStarting: boolean
  onClose: () => void
  onStart: (item: CoachSessionItem) => void
}) {
  const snapshot = item ? parseProgramTemplateSnapshot(item.session.template_snapshot) : null

  return (
    <Drawer open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent>
        {item ? (
          <>
            <DrawerHeader className="text-left">
              <DrawerTitle>{item.title}</DrawerTitle>
              <DrawerDescription>
                {item.subtitle} · {item.dueLabel}
              </DrawerDescription>
            </DrawerHeader>
            <div className="max-h-[55vh] space-y-3 overflow-y-auto px-4" data-testid="coach-session-preview">
              {snapshot?.exercises.map((exercise, index) => (
                <div key={`${exercise.exerciseId}-${index}`} className="rounded-xl bg-surface2 p-3">
                  <p className="text-sm font-bold">{exercise.exerciseName}</p>
                  <ol className="mt-1 space-y-0.5 text-[13px] text-text2">
                    {exercise.sets.map((set, setIndex) => (
                      <li key={setIndex}>
                        Série {setIndex + 1}
                        {set.setType === 'warmup' ? ' (échauffement)' : ''} : {formatPrescribedSet(set)}
                      </li>
                    ))}
                  </ol>
                </div>
              )) ?? <p className="text-sm text-text2">Contenu indisponible.</p>}
              <p className="flex items-center gap-1.5 text-xs text-text2">
                <Lock className="size-3.5" />
                Séance définie par votre coach. Vous pourrez adapter charges et exercices pendant la séance.
              </p>
            </div>
            <DrawerFooter>
              {item.status !== 'done' ? (
                <Button type="button" disabled={isStarting} onClick={() => onStart(item)}>
                  <Play className="size-4" />
                  Démarrer
                </Button>
              ) : null}
            </DrawerFooter>
          </>
        ) : null}
      </DrawerContent>
    </Drawer>
  )
}
