import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { addDays, format } from 'date-fns'
import {
  Bell,
  CalendarCheck,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Hourglass,
  Lock,
  Plus,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { BackLink } from '@/components/group-class/class-ui'
import { CoachClassPage } from '@/components/group-class/coach/coach-page'
import { WeekGrid, WeekList } from '@/components/group-class/coach/ClassCalendar'
import { Button } from '@/components/ui/button'
import { ListSkeleton, Pill, QueryErrorState, StatCard } from '@/design-system'
import { useCoachGroupClasses, useMarkGroupClassesSeen } from '@/hooks/useCoachGroupClasses'
import { describeCoachError } from '@/lib/group-class/errors'
import { localDateKey } from '@/lib/group-class/format'
import { deviceTimeZone, slotDay } from '@/lib/group-class/labels'
import { weekSummary } from '@/lib/group-class/occupancy'
import { weekDays, weekLabel, weekStart } from '@/lib/group-class/week'

export const Route = createFileRoute('/coach/classes/')({
  validateSearch: (search: Record<string, unknown>): { semaine?: string } =>
    typeof search.semaine === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.semaine)
      ? { semaine: search.semaine }
      : {},
  component: CoachClassesPage,
})

function CoachClassesPage() {
  const { semaine } = Route.useSearch()
  const navigate = useNavigate({ from: '/coach/classes/' })
  const start = useMemo(() => weekStart(semaine), [semaine])
  const days = weekDays(start)
  // Une journée de marge : le jour du lieu peut différer de celui de l'appareil.
  const query = useCoachGroupClasses(addDays(start, -1), addDays(start, 8))
  const today = localDateKey(new Date().toISOString(), deviceTimeZone())
  const data = query.data
  const sessions = (data?.sessions ?? []).filter((session) =>
    days.includes(localDateKey(session.starts_at, session.time_zone)),
  )
  const summary = weekSummary(sessions)

  // Le nombre lu à l'arrivée reste affiché, la prochaine visite repart de zéro.
  const [newBookings, setNewBookings] = useState<number | null>(null)
  if (data && newBookings === null) setNewBookings(data.new_bookings)
  const { mutate: markSeen } = useMarkGroupClassesSeen()
  const loaded = Boolean(data)
  useEffect(() => {
    if (loaded) markSeen()
  }, [loaded, markSeen])

  const goTo = (date: Date) =>
    void navigate({ search: { semaine: format(date, 'yyyy-MM-dd') }, replace: true })

  const canPublish = data?.can_publish ?? false
  const isEmpty = data !== undefined && data.classes.length === 0
  const newClass = (className?: string) => (
    <Button variant="pill" className={className} asChild>
      <Link to="/coach/classes/new">
        <Plus className="size-5" aria-hidden />
        Nouveau cours
      </Link>
    </Button>
  )

  return (
    <CoachClassPage
      back={<div className="md:hidden"><BackLink to="/coach/programs" label="Programmes" /></div>}
      title="Cours"
      description={
        query.isPending
          ? 'Chargement de vos séances…'
          : isEmpty
            ? 'Vos séances de la semaine, les places prises et la liste d’attente.'
            : summary.sentence
      }
      actions={canPublish && !isEmpty ? newClass('w-auto px-6') : null}
      dock={canPublish ? newClass() : null}
    >
      {query.isPending ? <ListSkeleton rows={4} label="Chargement de vos séances" /> : null}
      {query.error ? (
        <QueryErrorState
          error={query.error}
          fallbackMessage={describeCoachError(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : null}

      {data && isEmpty ? (
        <section className="flex flex-col items-center gap-3 rounded-[20px] bg-surface px-5 py-10 text-center md:py-16">
          <span className="flex size-[72px] items-center justify-center rounded-full bg-surface2 text-accent-ui">
            {canPublish ? (
              <CalendarPlus className="size-8" strokeWidth={1.5} aria-hidden />
            ) : (
              <Lock className="size-8" strokeWidth={1.5} aria-hidden />
            )}
          </span>
          <h2 className="text-xl font-bold">
            {canPublish ? 'Ouvrez votre premier cours' : 'Les cours arrivent bientôt'}
          </h2>
          <p className="max-w-[420px] text-[15px] text-text2">
            {canPublish
              ? 'Choisissez une date et un nombre de places. Vous recevez un lien à partager, et vos participants réservent en un geste.'
              : 'La réservation de cours collectifs s’ouvre d’abord à quelques coachs. Elle apparaîtra ici dès qu’elle sera disponible pour vous.'}
          </p>
          {canPublish ? <div className="hidden md:block">{newClass('w-auto px-6')}</div> : null}
        </section>
      ) : null}

      {data && !isEmpty ? (
        <>
          <div className="hidden gap-3 md:grid md:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={<CalendarCheck className="size-4" aria-hidden />}
              value={String(summary.count)}
              label="Séances cette semaine"
            />
            <StatCard
              icon={<Users className="size-4" aria-hidden />}
              value={`${summary.taken} / ${summary.seats}`}
              label="Places prises"
              sub={summary.fill === null ? undefined : `${summary.fill} % de remplissage`}
            />
            <StatCard
              icon={<Hourglass className="size-4" aria-hidden />}
              value={String(summary.waitlisted)}
              label="En attente"
            />
            <StatCard
              icon={<Bell className="size-4" aria-hidden />}
              value={String(newBookings ?? 0)}
              label="Nouvelles réservations"
              sub="Depuis votre dernière visite"
            />
          </div>
          {newBookings ? (
            <p className="text-sm font-semibold text-brand-accent md:hidden">
              {newBookings > 1
                ? `${newBookings} nouvelles réservations depuis votre dernière visite.`
                : 'Une nouvelle réservation depuis votre dernière visite.'}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2 md:flex-none md:justify-start">
              <Button size="icon" aria-label="Semaine précédente" onClick={() => goTo(addDays(start, -7))}>
                <ChevronLeft className="size-5" aria-hidden />
              </Button>
              <h2 className="min-w-0 text-center text-base font-bold md:min-w-[230px]" aria-live="polite">
                {weekLabel(start)}
              </h2>
              <Button size="icon" aria-label="Semaine suivante" onClick={() => goTo(addDays(start, 7))}>
                <ChevronRight className="size-5" aria-hidden />
              </Button>
            </div>
            {!days.includes(today) ? (
              <Button
                size="sm"
                variant="tonal"
                className="bg-surface"
                onClick={() => void navigate({ search: {}, replace: true })}
              >
                Aujourd’hui
              </Button>
            ) : null}
          </div>

          <div className="hidden lg:block">
            <WeekGrid sessions={sessions} days={days} today={today} />
          </div>
          <div className="lg:hidden">
            <WeekList sessions={sessions} days={days} today={today} />
            {sessions.length === 0 ? (
              <p className="rounded-[20px] bg-surface p-5 text-sm text-text2">
                Aucune séance cette semaine.
              </p>
            ) : null}
          </div>

          <section aria-labelledby="mes-cours" className="flex flex-col gap-2">
            <h2 id="mes-cours" className="text-base font-bold">
              Vos cours
            </h2>
            <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {data.classes.map((item) => (
                <li key={item.id}>
                  <Link
                    to="/coach/classes/$classId"
                    params={{ classId: item.id }}
                    className="flex min-h-16 items-center gap-3 rounded-[20px] bg-surface px-4 py-3 outline-none focus-visible:outline-3 focus-visible:outline-focus"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold">{item.title}</span>
                      <span className="block text-[13px] text-text2">
                        {item.archived
                          ? 'Ne prend plus de réservation'
                          : item.next_starts_at
                            ? `Prochaine séance : ${slotDay(
                                {
                                  starts_at: item.next_starts_at,
                                  ends_at: item.next_starts_at,
                                  time_zone: deviceTimeZone(),
                                },
                                {},
                              ).toLowerCase()}`
                            : 'Aucune séance à venir'}
                      </span>
                    </span>
                    {item.archived ? <Pill>Archivé</Pill> : null}
                    <ChevronRight className="size-[18px] shrink-0 text-text2" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </CoachClassPage>
  )
}
