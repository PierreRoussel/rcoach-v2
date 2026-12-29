import { Link } from '@tanstack/react-router'
import { Check, ClipboardCheck, Radio } from 'lucide-react'

import { CoachInviteButton } from '@/components/group-class/coach/CoachInviteButton'
import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import type { TodayClass } from '@/hooks/useTodayClasses'
import { CHECK_IN_OPENS_MS } from '@/lib/group-class/booking'
import { formatTime, formatTimeRange } from '@/lib/group-class/format'
import { onlineLabel } from '@/lib/group-class/labels'

/** Jour de cours : l'accueil mène droit à l'appel. */
export function TodayClassCards({ sessions }: { sessions: TodayClass[] }) {
  return sessions.map((session, index) => {
    const full = session.confirmed >= session.capacity
    const opens = formatTime(
      new Date(Date.parse(session.starts_at) - CHECK_IN_OPENS_MS).toISOString(),
      session.time_zone,
    )
    const variant = index === 0 ? 'pill' : 'tonal'
    return (
      <section
        key={session.id}
        aria-label={`Cours du jour : ${session.title}`}
        className="flex flex-col gap-4 rounded-[20px] bg-surface p-5 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="text-xs font-bold tracking-[0.12em] text-brand-accent uppercase">Cours du jour</p>
          <h2 className="text-xl leading-tight font-bold">{session.title}</h2>
          <p className="text-sm text-text2">
            {[
              formatTimeRange(session.starts_at, session.ends_at, session.time_zone),
              session.venue || (session.online_url ? onlineLabel(session) : ''),
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <Pill tone={full ? 'secondary' : 'default'}>
              {full ? <Check className="size-3.5" aria-hidden /> : null}
              {session.confirmed}/{session.capacity} {session.confirmed > 1 ? 'inscrits' : 'inscrit'}
            </Pill>
            {session.waitlisted > 0 ? <Pill>{session.waitlisted} en attente</Pill> : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 md:items-center">
          {session.attendanceOpen && session.live && !session.live_ended_at ? (
            <Button variant={variant} asChild className="md:px-6">
              <Link to="/live/$sessionId" params={{ sessionId: session.id }}>
                <Radio className="size-5" aria-hidden />
                {session.live_started_at ? 'Revenir au live' : 'Préparer le live'}
              </Link>
            </Button>
          ) : session.attendanceOpen ? (
            <Button variant={variant} asChild className="md:px-6">
              <Link to="/coach/classes/sessions/$sessionId/attendance" params={{ sessionId: session.id }}>
                <ClipboardCheck className="size-5" aria-hidden />
                Faire l’appel
              </Link>
            </Button>
          ) : (
            <Button variant={variant} asChild className="md:px-6">
              <Link to="/coach/classes/sessions/$sessionId" params={{ sessionId: session.id }}>
                Voir la séance
              </Link>
            </Button>
          )}
          {session.inviteToken ? (
            <CoachInviteButton session={session} title={session.title} token={session.inviteToken} />
          ) : null}
          <p className="text-center text-[13px] text-text2">
            {session.live
              ? 'Les présences du live se notent seules.'
              : session.attendanceOpen ? `L’appel est ouvert depuis ${opens}.` : `L’appel ouvre à ${opens}.`}
          </p>
        </div>
      </section>
    )
  })
}
