import { createFileRoute, Link } from '@tanstack/react-router'
import {
  Archive,
  CalendarPlus,
  ChevronRight,
  CircleCheck,
  Clock,
  Link2,
  Pencil,
  RefreshCw,
  Share2,
  UserX,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { CARD, Notice } from '@/components/group-class/class-ui'
import { ClassEditSheet } from '@/components/group-class/coach/ClassEditSheet'
import {
  ClassesBack,
  CoachClassError,
  CoachClassLoading,
  CoachClassPage,
} from '@/components/group-class/coach/coach-page'
import { CoachInviteButton } from '@/components/group-class/coach/CoachInviteButton'
import { ExtendSheet } from '@/components/group-class/coach/ExtendSheet'
import { OccupancyBar } from '@/components/group-class/coach/OccupancyBar'
import { FoldedPeople, PersonRow, TextAction } from '@/components/group-class/coach/people'
import { Button } from '@/components/ui/button'
import { StatCard } from '@/design-system'
import {
  useCoachGroupClass,
  useRefreshGroupClassContent,
  useRotateGroupClassLink,
  useUpdateGroupClass,
} from '@/hooks/useCoachGroupClasses'
import { useCoachSessionTemplates } from '@/hooks/useCoachSessionTemplates'
import { useNow } from '@/hooks/useNow'
import { useShareClassLink } from '@/hooks/useShareClassLink'
import { buildProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { classRhythm, classStats, sessionOutcome, sessionWindow } from '@/lib/group-class/class-stats'
import { describeCoachError } from '@/lib/group-class/errors'
import { plural, slotDay } from '@/lib/group-class/labels'
import type { CoachGroupClass } from '@/lib/group-class/types'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/coach/classes/$classId')({
  component: CoachGroupClassPage,
})

function CoachGroupClassPage() {
  const { classId } = Route.useParams()
  const query = useCoachGroupClass(classId)
  if (query.data) return <GroupClassSheet groupClass={query.data} />
  if (query.error) return <CoachClassError error={query.error} onRetry={() => void query.refetch()} />
  return <CoachClassLoading label="Chargement du cours" />
}

function GroupClassSheet({ groupClass }: { groupClass: CoachGroupClass }) {
  const now = useNow()
  const [allSessions, setAllSessions] = useState(false)
  const [sheet, setSheet] = useState<'extend' | 'edit' | null>(null)
  const share = useShareClassLink()
  const update = useUpdateGroupClass()

  const archived = groupClass.archived_at !== null
  const stats = classStats(groupClass.sessions, now)
  const sessions = allSessions ? groupClass.sessions : sessionWindow(groupClass.sessions, now)
  const next = groupClass.sessions
    .filter((session) => session.status === 'scheduled' && Date.parse(session.starts_at) > now)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0]
  const capacities = new Set(groupClass.sessions.map((session) => session.capacity))

  const reopen = () =>
    update.mutate(
      { classId: groupClass.id, changes: { archived: false } },
      {
        onSuccess: () => toast.success('Cours rouvert, avec un nouveau lien à partager.'),
        onError: (error) => toast.error(describeCoachError(error)),
      },
    )
  const mainAction = archived ? (
    <Button variant="pill" className="md:w-auto md:px-6" disabled={update.isPending} onClick={reopen}>
      <Archive className="size-5" aria-hidden />
      Rouvrir le cours
    </Button>
  ) : (
    <Button variant="pill" className="md:w-auto md:px-6" onClick={() => setSheet('extend')}>
      <CalendarPlus className="size-5" aria-hidden />
      Prolonger la série
    </Button>
  )
  const shareButton = (className?: string) =>
    archived ? null : (
      <Button
        variant="tonal"
        className={className}
        onClick={() => void share(groupClass.title, groupClass.share_token)}
      >
        <Share2 className="size-[18px]" aria-hidden />
        Partager le lien
      </Button>
    )

  /** Invitation à la prochaine date ; les autres se créent depuis leur séance. */
  const inviteButton = (className?: string) =>
    archived || !next ? null : (
      <CoachInviteButton
        session={next}
        title={groupClass.title}
        token={groupClass.share_token}
        className={className}
      />
    )

  return (
    <CoachClassPage
      back={<ClassesBack />}
      eyebrow={archived ? 'Cours archivé' : 'Fiche du cours'}
      title={groupClass.title}
      description={classRhythm(groupClass.sessions)}
      actions={
        <>
          {inviteButton()}
          {shareButton()}
          {mainAction}
        </>
      }
      dock={mainAction}
    >
      {archived ? (
        <Notice icon={Archive} title="Ce cours est archivé.">
          Son lien ne marche plus et personne ne peut réserver. Les séances déjà réservées ont lieu, et
          l’historique des participants est conservé.
        </Notice>
      ) : null}
      {inviteButton('bg-surface md:hidden')}
      {shareButton('bg-surface md:hidden')}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          icon={<Users className="size-4" aria-hidden />}
          value={stats.fill === null ? '–' : `${stats.fill}\u00a0%`}
          label="Remplissage"
          sub={
            stats.past > 0
              ? `${plural(stats.taken, 'place prise', 'places prises')} sur ${stats.seats}`
              : 'Aucune séance passée'
          }
        />
        <StatCard
          icon={<CircleCheck className="size-4" aria-hidden />}
          value={String(stats.present)}
          label={stats.present > 1 ? 'Présences' : 'Présence'}
          sub={
            stats.past > 0
              ? `Sur ${plural(stats.past, 'séance passée', 'séances passées')}`
              : undefined
          }
        />
        <StatCard
          icon={<UserX className="size-4" aria-hidden />}
          value={String(stats.absent)}
          label={stats.absent > 1 ? 'Absences' : 'Absence'}
          sub={stats.taken > 0 ? `Sur ${plural(stats.taken, 'inscrit')}` : undefined}
        />
        <StatCard
          icon={<Clock className="size-4" aria-hidden />}
          value={String(stats.lateCancels)}
          label={stats.lateCancels > 1 ? 'Annulations tardives' : 'Annulation tardive'}
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className={cn(CARD, 'gap-1')}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-bold">Séances</h2>
              <span className="text-[13px] text-text2">
                {capacities.size === 1 ? `places prises sur ${[...capacities][0]}` : 'places prises'}
              </span>
            </div>
            <ul>
              {sessions.map((session) => {
                const cancelled = session.status === 'cancelled'
                const past = Date.parse(session.ends_at) <= now
                return (
                  <li key={session.id}>
                    <Link
                      to="/coach/classes/sessions/$sessionId"
                      params={{ sessionId: session.id }}
                      className="grid min-h-14 grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto] items-center gap-3 rounded-xl py-1.5 outline-none focus-visible:outline-3 focus-visible:outline-focus"
                    >
                      <span className="min-w-0">
                        <span className={cn('block text-[15px] font-bold', cancelled && 'line-through')}>
                          {slotDay(session, { year: false })}
                        </span>
                        <span className="block text-[13px] text-text2">{sessionOutcome(session, now)}</span>
                      </span>
                      {cancelled ? (
                        <span />
                      ) : (
                        <OccupancyBar
                          taken={session.confirmed}
                          seats={session.capacity}
                          tone={past ? 'sage' : 'accent'}
                        />
                      )}
                      <span className="min-w-8 text-right text-[15px] font-bold tabular-nums">
                        {cancelled
                          ? ''
                          : capacities.size === 1
                            ? session.confirmed
                            : `${session.confirmed}/${session.capacity}`}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
            {!allSessions && sessions.length < groupClass.sessions.length ? (
              <TextAction onClick={() => setAllSessions(true)}>
                Voir les {groupClass.sessions.length} dates
              </TextAction>
            ) : null}
          </section>
          <p className="hidden text-[13px] text-text2 lg:block">{PRIVACY}</p>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <section className={cn(CARD, 'gap-1.5')}>
            <h2 className="text-base font-bold">Habitués</h2>
            {groupClass.regulars.length > 0 ? (
              <>
                <p className="text-[13px] text-text2">
                  {plural(groupClass.regulars.length, 'personne venue', 'personnes venues')} au moins 2 fois.
                </p>
                <FoldedPeople items={groupClass.regulars} moreLabel={`Voir les ${groupClass.regulars.length} habitués`}>
                  {(person) => (
                    <PersonRow key={person.name} name={person.name} note={`${person.visits} venues sur ${stats.past}`} />
                  )}
                </FoldedPeople>
              </>
            ) : (
              <p className="text-sm text-text2">
                Les personnes venues au moins 2 fois apparaîtront ici, une fois l’appel fait.
              </p>
            )}
          </section>
          {archived ? null : <ManageCard groupClass={groupClass} onEdit={() => setSheet('edit')} />}
        </div>
      </div>
      <p className="text-[13px] text-text2 lg:hidden">{PRIVACY}</p>

      {sheet === 'extend' ? <ExtendSheet groupClass={groupClass} onClose={() => setSheet(null)} /> : null}
      {sheet === 'edit' ? <ClassEditSheet groupClass={groupClass} onClose={() => setSheet(null)} /> : null}
    </CoachClassPage>
  )
}

const PRIVACY =
  'Le cardio n’apparaît jamais ici. Vous le voyez seulement pour vos clients, sur leur fiche.'

function ManageCard({ groupClass, onEdit }: { groupClass: CoachGroupClass; onEdit: () => void }) {
  const templates = useCoachSessionTemplates({ enabled: groupClass.workout_template_id !== null })
  const template = templates.data.find((item) => item.id === groupClass.workout_template_id)
  const refresh = useRefreshGroupClassContent()
  const rotate = useRotateGroupClassLink()
  const update = useUpdateGroupClass()
  const onError = (error: unknown) => toast.error(describeCoachError(error))

  async function refreshContent() {
    if (!template) return
    const confirmed = await requestConfirm({
      title: 'Mettre à jour les séances à venir ?',
      description: `Leur programme sera remplacé par le contenu actuel de « ${template.name} ». Les séances passées ne changent pas.`,
      confirmLabel: 'Mettre à jour',
    })
    if (!confirmed) return
    refresh.mutate(
      { classId: groupClass.id, snapshot: buildProgramTemplateSnapshot(template) },
      {
        onSuccess: ({ updated }) =>
          toast.success(`${plural(updated, 'séance')} ${updated > 1 ? 'mises' : 'mise'} à jour.`),
        onError,
      },
    )
  }

  async function renewLink() {
    const confirmed = await requestConfirm({
      title: 'Renouveler le lien ?',
      description:
        'L’ancien lien cesse de marcher tout de suite. Les réservations déjà prises restent valables.',
      confirmLabel: 'Renouveler',
    })
    if (!confirmed) return
    rotate.mutate(groupClass.id, {
      onSuccess: () => toast.success('Lien renouvelé. Partagez le nouveau.'),
      onError,
    })
  }

  async function archive() {
    const confirmed = await requestConfirm({
      title: 'Archiver ce cours ?',
      description:
        'Son lien cesse de marcher et personne ne peut plus réserver. Les séances déjà réservées ont lieu tant que vous ne les annulez pas.',
      confirmLabel: 'Archiver',
      destructive: true,
    })
    if (!confirmed) return
    update.mutate({ classId: groupClass.id, changes: { archived: true } }, { onError })
  }

  return (
    <section className={cn(CARD, 'gap-1.5')}>
      <h2 className="text-base font-bold">Gérer</h2>
      <ul>
        <ManageRow icon={Pencil} title="Modifier la fiche" text="Titre, description, accès, prix" onClick={onEdit} />
        {template ? (
          <ManageRow
            icon={RefreshCw}
            title="Mettre à jour les séances à venir"
            text="Avec le contenu actuel du modèle"
            disabled={refresh.isPending}
            onClick={() => void refreshContent()}
          />
        ) : null}
        <ManageRow
          icon={Link2}
          title="Renouveler le lien"
          text="L’ancien lien cesse de marcher"
          disabled={rotate.isPending}
          onClick={() => void renewLink()}
        />
        <ManageRow
          icon={Archive}
          title="Archiver le cours"
          disabled={update.isPending}
          onClick={() => void archive()}
        />
      </ul>
    </section>
  )
}

function ManageRow({
  icon: Icon,
  title,
  text,
  disabled,
  onClick,
}: {
  icon: LucideIcon
  title: string
  text?: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <li className="border-t border-line">
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className="flex min-h-14 w-full items-center gap-3 py-2 text-left outline-none focus-visible:outline-3 focus-visible:outline-focus disabled:text-text2"
      >
        <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">{title}</span>
          {text ? <span className="block text-[13px] text-text2">{text}</span> : null}
        </span>
        <ChevronRight className="size-[18px] shrink-0 text-text2" aria-hidden />
      </button>
    </li>
  )
}
