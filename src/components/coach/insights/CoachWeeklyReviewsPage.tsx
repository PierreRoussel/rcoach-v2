import { Link } from '@tanstack/react-router'
import { Search, UserPlus, UserRound } from 'lucide-react'
import { memo, useMemo, useState } from 'react'

import { WEEKLY_REVIEW_MAX_WEEKS_BACK, WeeklyReviewStat } from '@/components/coach/insights/ClientWeeklyReviewTile'
import { WatchSeverityBadge } from '@/components/coach/insights/CoachWatchlist'
import { WeeklyReviewActionButtons, WeeklyReviewWeekNav } from '@/components/coach/insights/weekly-review-controls'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { UserAvatar } from '@/components/profile/UserAvatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ChoiceChip, ListSkeleton, PageHeader, QueryErrorState } from '@/design-system'
import { useCoachPortfolio } from '@/hooks/useCoachClientInsights'
import { useCoachWeeklyReviews } from '@/hooks/useCoachWeeklyReviews'
import type { InsightProgram } from '@/lib/coach/client-insights'
import {
  buildWeeklyReviewText,
  isWeeklyReviewEmpty,
  weekOffsetTitle,
  weekRangeLabel,
  weekStartFromOffset,
  weeklyReviewHighlights,
} from '@/lib/coach/client-weekly-review'
import {
  WEEKLY_REVIEWS_DEFAULT_OFFSET,
  WEEKLY_REVIEWS_PAGE_SIZE,
  buildWeeklyReviewForClient,
  filterWeeklyReviewClients,
  orderWeeklyReviewClients,
  type ClientWeekData,
  type WeeklyReviewClient,
  type WeeklyReviewFilter,
} from '@/lib/coach/coach-weekly-reviews'
import { countLabel } from '@/lib/i18n/plural'

const NO_CLIENTS: WeeklyReviewClient[] = []

type RowProps = {
  client: WeeklyReviewClient
  /** Données du client ; undefined si son lot n'a rien renvoyé pour lui. */
  data: ClientWeekData | undefined
  /** Lot chargé : sans données, la semaine est vide (pas un chargement). */
  loaded: boolean
  loading: boolean
  programs: ReadonlyArray<InsightProgram & { athlete_id: string }>
  monday: Date
}

function RowMetricsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-hidden>
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-[68px] rounded-2xl" />
      ))}
    </div>
  )
}

const WeeklyReviewRow = memo(function WeeklyReviewRow({ client, data, loaded, loading, programs, monday }: RowProps) {
  const review = useMemo(
    () => (loaded ? buildWeeklyReviewForClient({ client, data, programs, monday }) : null),
    [client, data, loaded, programs, monday],
  )
  const highlights = review ? weeklyReviewHighlights(review) : null
  const text = review ? buildWeeklyReviewText(review, client.label) : ''
  const watch = client.watch
  const titleId = `weekly-review-${client.athleteId}`

  return (
    <li
      className="flex flex-col gap-3 rounded-[20px] bg-surface p-4 sm:p-5"
      data-testid="weekly-reviews-row"
      data-athlete-id={client.athleteId}
      aria-labelledby={titleId}
    >
      <div className="flex min-w-0 items-start gap-3">
        <UserAvatar displayName={client.label} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <h2 id={titleId} className="m-0 min-w-0 truncate text-base font-bold">
              {client.label}
            </h2>
            {watch ? <WatchSeverityBadge severity={watch.severity} testId="weekly-reviews-priority" /> : null}
          </div>
          {watch ? (
            <p className="m-0 mt-0.5 text-sm text-text2">{watch.signals.map((signal) => signal.reason).join(' · ')}</p>
          ) : (
            <p className="m-0 mt-0.5 text-sm text-text2">Sur les rails</p>
          )}
        </div>
      </div>

      {!review || !highlights ? (
        loading ? <RowMetricsSkeleton /> : null
      ) : isWeeklyReviewEmpty(review) ? (
        <p className="m-0 rounded-2xl bg-surface2 p-3 text-sm text-text2" data-testid="weekly-reviews-row-empty">
          Aucune séance, aucun repas ni aucune pesée enregistrés sur cette semaine.
        </p>
      ) : (
        <dl
          className="m-0 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
          aria-labelledby={titleId}
          data-testid="weekly-reviews-stats"
        >
          <WeeklyReviewStat label="Séances" hint={highlights.sessions.hint}>
            {highlights.sessions.value}
          </WeeklyReviewStat>
          <WeeklyReviewStat label="Volume" hint={highlights.volume.hint}>
            {highlights.volume.value}
          </WeeklyReviewStat>
          <WeeklyReviewStat label="Nutrition" hint={highlights.nutrition.hint}>
            <span data-testid="weekly-reviews-nutrition">{highlights.nutrition.value}</span>
          </WeeklyReviewStat>
          <WeeklyReviewStat label="Poids" hint={highlights.weight.hint}>
            <span data-testid="weekly-reviews-weight">{highlights.weight.value}</span>
          </WeeklyReviewStat>
          <WeeklyReviewStat
            className="col-span-2 sm:col-span-1"
            label="Records"
            hint={highlights.records.hint ? <span className="line-clamp-2">{highlights.records.hint}</span> : null}
          >
            {highlights.records.value}
          </WeeklyReviewStat>
        </dl>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="tonal" size="sm" asChild>
          <Link
            to="/coach/clients/$athleteId"
            params={{ athleteId: client.athleteId }}
            aria-label={`Ouvrir la fiche de ${client.label}`}
          >
            <UserRound className="size-4" aria-hidden />
            Fiche
          </Link>
        </Button>
        {review ? (
          <WeeklyReviewActionButtons
            text={text}
            review={review}
            clientName={client.label}
            email={client.email}
            copyAriaLabel={`Copier le bilan de ${client.label}`}
            copyTestId="weekly-reviews-copy"
          />
        ) : null}
      </div>
    </li>
  )
})

/** Page « Bilans de la semaine » (SPEC-COACH-010) : tous les clients actifs, par priorité. */
export function CoachWeeklyReviewsPage({ now }: { now?: Date } = {}) {
  const portfolio = useCoachPortfolio()
  const [offset, setOffset] = useState(WEEKLY_REVIEWS_DEFAULT_OFFSET)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<WeeklyReviewFilter>('all')
  const [limit, setLimit] = useState(WEEKLY_REVIEWS_PAGE_SIZE)

  const reference = useMemo(() => now ?? new Date(), [now])
  const monday = useMemo(() => weekStartFromOffset(reference, offset), [reference, offset])

  const ordered = useMemo(
    () => orderWeeklyReviewClients(portfolio.clients, portfolio.watchlist, portfolio.selfId),
    [portfolio.clients, portfolio.watchlist, portfolio.selfId],
  )
  const priorityCount = ordered.filter((client) => client.watch != null).length
  const filtered = useMemo(() => filterWeeklyReviewClients(ordered, query, filter), [ordered, query, filter])
  const visible = filtered.slice(0, limit)
  const visibleIds = useMemo(() => new Set(visible.map((client) => client.athleteId)), [visible])
  // Lots calculés sur l'ordre final : on attend la watchlist (portefeuille chargé).
  const reviews = useCoachWeeklyReviews({ clients: portfolio.isLoading ? NO_CLIENTS : ordered, visibleIds, monday })
  const programs = portfolio.programs

  const remaining = filtered.length - visible.length

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4">
      <CoachPageTitle title="Bilans de la semaine" />
      <PageHeader
        eyebrow="Coach"
        title="Bilans de la semaine"
        titleAction={<CoachHelpLink slug="bilans-semaine" label="les bilans de la semaine" />}
        description="Le bilan de chacun de vos clients actifs, du plus urgent au moins urgent."
      />

      <section
        aria-label="Semaine et filtres"
        className="flex flex-col gap-4 rounded-[20px] bg-surface p-4 sm:p-5"
        data-testid="weekly-reviews-toolbar"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 text-lg font-extrabold" aria-live="polite" data-testid="weekly-reviews-range">
            {weekOffsetTitle(offset)} <span className="font-semibold text-text2">· {weekRangeLabel(monday)}</span>
          </p>
          <WeeklyReviewWeekNav
            offset={offset}
            onChange={setOffset}
            maxWeeksBack={WEEKLY_REVIEW_MAX_WEEKS_BACK}
            homeOffset={WEEKLY_REVIEWS_DEFAULT_OFFSET}
            homeLabel="Semaine dernière"
          />
        </div>
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <label className="relative block md:w-80">
            <span className="sr-only">Rechercher un client</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-text3"
              aria-hidden
            />
            <Input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setLimit(WEEKLY_REVIEWS_PAGE_SIZE)
              }}
              placeholder="Nom ou email…"
              className="h-11 pl-10"
            />
          </label>
          <div role="radiogroup" aria-label="Clients affichés" className="flex flex-wrap gap-2">
            <ChoiceChip
              role="radio"
              selected={filter === 'all'}
              label={`Tous (${ordered.length})`}
              onToggle={() => {
                setFilter('all')
                setLimit(WEEKLY_REVIEWS_PAGE_SIZE)
              }}
            />
            <ChoiceChip
              role="radio"
              selected={filter === 'priority'}
              label={`À voir en priorité (${priorityCount})`}
              onToggle={() => {
                setFilter('priority')
                setLimit(WEEKLY_REVIEWS_PAGE_SIZE)
              }}
            />
          </div>
        </div>
      </section>

      {portfolio.isLoading ? <ListSkeleton variant="cards" rows={3} label="Chargement des bilans" /> : null}

      {!portfolio.isLoading && portfolio.error ? (
        <QueryErrorState
          error={portfolio.error}
          onRetry={portfolio.refetch}
          fallbackMessage="Impossible de charger vos clients."
        />
      ) : null}

      {!portfolio.isLoading && !portfolio.error && reviews.error ? (
        <QueryErrorState
          error={reviews.error}
          onRetry={reviews.refetch}
          fallbackMessage="Impossible de calculer les bilans de la semaine."
        />
      ) : null}

      {!portfolio.isLoading && !portfolio.error && ordered.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-[20px] bg-surface p-5" data-testid="weekly-reviews-empty">
          <p className="m-0 text-sm text-text2">
            Aucun client actif pour le moment. Dès qu’un client accepte votre invitation, son bilan apparaît ici chaque
            semaine.
          </p>
          <Button variant="tonal" asChild>
            <Link to="/coach/clients">
              <UserPlus className="size-4" aria-hidden />
              Inviter un client
            </Link>
          </Button>
        </div>
      ) : null}

      {!portfolio.isLoading && !portfolio.error && ordered.length > 0 && filtered.length === 0 ? (
        <p className="m-0 rounded-[20px] bg-surface p-5 text-sm text-text2" data-testid="weekly-reviews-no-match">
          {query.trim()
            ? `Aucun client ne correspond à « ${query.trim()} ».`
            : 'Aucun client à voir en priorité : tout le monde est sur les rails.'}
        </p>
      ) : null}

      {!portfolio.isLoading && !portfolio.error && visible.length > 0 ? (
        <>
          <p className="sr-only" aria-live="polite">
            {countLabel(filtered.length, 'client affiché', 'clients affichés')}
          </p>
          <ul className="m-0 flex list-none flex-col gap-4 p-0" data-testid="weekly-reviews-list">
            {visible.map((client) => (
              <WeeklyReviewRow
                key={client.athleteId}
                client={client}
                data={reviews.byAthlete.get(client.athleteId)}
                loaded={reviews.loadedIds.has(client.athleteId)}
                loading={reviews.loadingIds.has(client.athleteId)}
                programs={programs}
                monday={monday}
              />
            ))}
          </ul>
          {remaining > 0 ? (
            <Button
              type="button"
              variant="tonal"
              className="w-full sm:w-auto"
              onClick={() => setLimit((value) => value + WEEKLY_REVIEWS_PAGE_SIZE)}
              data-testid="weekly-reviews-more"
            >
              Afficher {countLabel(Math.min(remaining, WEEKLY_REVIEWS_PAGE_SIZE), 'client', 'clients')} de plus
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
