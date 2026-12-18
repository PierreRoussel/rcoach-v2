import { Link } from '@tanstack/react-router'
import { ClipboardCheck, ClipboardList, Mail, Send, UserRound } from 'lucide-react'
import { useState } from 'react'

import { RISK_COLORS } from '@/components/coach/insights/risk-colors'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { UserAvatar } from '@/components/profile/UserAvatar'
import { Button } from '@/components/ui/button'
import { RC } from '@/components/workout/recap/colors'
import { ListSkeleton, Pill, QueryErrorState } from '@/design-system'
import { watchlistMailto, type WatchItem, type WatchSeverity } from '@/lib/coach/coach-watchlist'

/** Lignes visibles avant « Voir les N autres ». */
export const WATCHLIST_VISIBLE_ROWS = 5

const SEVERITY_COLORS: Record<WatchSeverity, string> = {
  high: RISK_COLORS.risk,
  medium: RISK_COLORS.watch,
  low: RC.text3,
}

const SEVERITY_LABELS: Record<WatchSeverity, string> = {
  high: 'Prioritaire',
  medium: 'À voir',
  low: 'À relancer',
}

/** Pastille de niveau d'urgence (« Prioritaire », « À voir », « À relancer »). */
export function WatchSeverityBadge({ severity, testId }: { severity: WatchSeverity; testId?: string }) {
  const color = SEVERITY_COLORS[severity]
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold" style={{ color }} data-testid={testId}>
      <i aria-hidden className="inline-block size-2 rounded-full" style={{ background: color }} />
      {SEVERITY_LABELS[severity]}
    </span>
  )
}

function WatchRowActions({ item }: { item: WatchItem }) {
  return (
    <div className="flex flex-wrap gap-2 sm:justify-end">
      {item.actions.includes('resend_invite') ? (
        <Button variant="tonal" size="sm" asChild>
          <Link to="/coach/clients">
            <Send className="size-4" aria-hidden />
            Relancer l’invitation
          </Link>
        </Button>
      ) : null}
      {item.actions.includes('assign_program') && item.athleteId ? (
        <Button variant="define" size="sm" asChild>
          <Link to="/coach/programs/new" search={{ athlete: item.athleteId }}>
            <ClipboardList className="size-4" aria-hidden />
            Assigner un programme
          </Link>
        </Button>
      ) : null}
      {item.actions.includes('email') && item.email ? (
        <Button variant="soft" size="sm" asChild>
          <a href={watchlistMailto(item.email, item.label)} aria-label={`Écrire à ${item.label}`}>
            <Mail className="size-4" aria-hidden />
            Écrire
          </a>
        </Button>
      ) : null}
      {item.actions.includes('open_record') && item.athleteId ? (
        <Button variant="tonal" size="sm" asChild>
          <Link
            to="/coach/clients/$athleteId"
            params={{ athleteId: item.athleteId }}
            aria-label={`Ouvrir la fiche de ${item.label}`}
          >
            <UserRound className="size-4" aria-hidden />
            Fiche
          </Link>
        </Button>
      ) : null}
    </div>
  )
}

function WatchRow({ item }: { item: WatchItem }) {
  return (
    <li
      className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
      data-testid="coach-watchlist-row"
      data-severity={item.severity}
    >
      <div className="flex min-w-0 items-start gap-3">
        <UserAvatar displayName={item.label} size="md" />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-bold">{item.label}</span>
            <WatchSeverityBadge severity={item.severity} />
          </div>
          <ul className="mt-0.5 space-y-0.5 text-sm text-text2">
            {item.signals.map((signal) => (
              <li key={signal.kind}>{signal.reason}</li>
            ))}
          </ul>
        </div>
      </div>
      <WatchRowActions item={item} />
    </li>
  )
}

type CoachWatchlistProps = {
  items: WatchItem[]
  isLoading: boolean
  error: unknown
  onRetry?: () => void
}

/** Bloc « Qui a besoin de vous » du tableau de bord coach (SPEC-COACH-011, partiel). */
export function CoachWatchlist({ items, isLoading, error, onRetry }: CoachWatchlistProps) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? items : items.slice(0, WATCHLIST_VISIBLE_ROWS)
  const hidden = items.length - visible.length

  return (
    <section
      id="qui-a-besoin-de-vous"
      aria-labelledby="coach-watchlist-title"
      className="scroll-mt-20 rounded-[20px] bg-surface p-5"
      data-testid="coach-watchlist"
    >
      <div className="flex items-start justify-between gap-3 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 id="coach-watchlist-title" className="text-base font-bold">
              Qui a besoin de vous
            </h2>
            {!isLoading && !error && items.length > 0 ? (
              <Pill tone="accent" className="text-xs">
                {items.length}
              </Pill>
            ) : null}
          </div>
          <p className="text-sm text-text2">
            Inactivité, séances prévues manquées, fréquence en baisse, programme terminé, invitations sans
            réponse.
          </p>
        </div>
        <CoachHelpLink slug="tableau-de-bord" label="le bloc Qui a besoin de vous" />
      </div>

      {isLoading ? <ListSkeleton variant="rows" rows={3} label="Chargement des clients à suivre" /> : null}

      {!isLoading && error ? (
        <QueryErrorState
          error={error}
          onRetry={onRetry}
          fallbackMessage="Impossible de calculer les clients à suivre."
          className="bg-surface2"
        />
      ) : null}

      {!isLoading && !error && items.length === 0 ? (
        <p className="text-sm text-text2" data-testid="coach-watchlist-empty">
          Tout le monde est sur les rails : aucun client à relancer pour le moment.
        </p>
      ) : null}

      {!isLoading && !error && items.length > 0 ? (
        <>
          <ul className="divide-y divide-line">
            {visible.map((item) => (
              <WatchRow key={item.key} item={item} />
            ))}
          </ul>
          {hidden > 0 || expanded ? (
            <button
              type="button"
              className="mt-3 min-h-11 text-sm font-bold underline"
              onClick={() => setExpanded((value) => !value)}
              aria-expanded={expanded}
            >
              {expanded ? 'Réduire la liste' : `Voir les ${hidden} autre${hidden > 1 ? 's' : ''}`}
            </button>
          ) : null}
        </>
      ) : null}

      {!isLoading && !error ? (
        <Button variant="tonal" size="sm" className="mt-3" asChild>
          <Link to="/coach/reviews" data-testid="coach-watchlist-reviews-link">
            <ClipboardCheck className="size-4" aria-hidden />
            Voir les bilans de la semaine
          </Link>
        </Button>
      ) : null}
    </section>
  )
}
