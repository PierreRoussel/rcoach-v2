import { Link } from '@tanstack/react-router'
import { CalendarClock, HeartPulse, ShieldAlert, Target } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { CoachHelpLink } from '@/components/help/CoachHelpLink'
import { ChartFigure, ListSkeleton, Pill, QueryErrorState, StatCard } from '@/design-system'
import { useCoachRetention } from '@/hooks/useCoachRetention'
import {
  formatFollowDuration,
  RETENTION_MONTHS,
  type CoachRetention,
  type RetentionMonth,
} from '@/lib/coach/coach-retention'
import { summarizeTrend } from '@/lib/ui/chart-summary'

/** `Partis` en `chart-5` : `chart-1` (accent) et `chart-3` (glucides) sont deux ocres trop proches côte à côte. */
const SERIES = {
  active: { label: 'Actifs', color: 'var(--chart-2)' },
  paused: { label: 'En pause', color: 'var(--chart-3)' },
  hidden: { label: 'Activité non visible', color: 'var(--text3)' },
  left: { label: 'Partis', color: 'var(--chart-5)' },
} as const

function shortMonth(label: string): string {
  return label.replace(/\s\d{4}$/, '')
}

/** Libellés de légende dans la couleur du texte (lisibles quelle que soit la série). */
function legendText(value: string) {
  return <span className="text-text2">{value}</span>
}

function percentLabel(value: number | null): string {
  return value == null ? '—' : `${value} %`
}

function Definitions({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 space-y-1 text-xs text-text2" data-testid="retention-definitions">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

function ClientsByMonthChart({ months }: { months: RetentionMonth[] }) {
  return (
    <ChartFigure
      summary={summarizeTrend({
        title: `Clients actifs par mois sur ${RETENTION_MONTHS} mois`,
        unit: 'clients',
        points: months.map((month) => ({ label: month.label, value: month.active })),
      })}
      table={{
        headers: ['Mois', 'Actifs', 'En pause', 'Activité non visible', 'Arrivées', 'Partis'],
        rows: months.map((month) => [
          month.label,
          String(month.active),
          String(month.paused),
          String(month.hidden),
          String(month.arrived),
          String(month.left),
        ]),
      }}
    >
      <div className="h-64 sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={months} margin={{ left: -16, right: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} tickFormatter={shortMonth} interval="preserveStartEnd" />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} formatter={legendText} />
            <Bar dataKey="active" stackId="followed" name={SERIES.active.label} fill={SERIES.active.color} />
            <Bar dataKey="paused" stackId="followed" name={SERIES.paused.label} fill={SERIES.paused.color} />
            <Bar
              dataKey="hidden"
              stackId="followed"
              name={SERIES.hidden.label}
              fill={SERIES.hidden.color}
              radius={[6, 6, 0, 0]}
            />
            <Bar dataKey="left" name={SERIES.left.label} fill={SERIES.left.color} radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFigure>
  )
}

function AdherenceChart({ months }: { months: RetentionMonth[] }) {
  const points = months
    .filter((month) => month.adherencePct != null)
    .map((month) => ({ label: month.label, value: month.adherencePct! }))
  return (
    <ChartFigure
      summary={summarizeTrend({ title: 'Adhérence moyenne par mois', unit: '%', points })}
      table={{
        headers: ['Mois', 'Séances prévues', 'Faites', 'Adhérence'],
        rows: months.map((month) => [
          month.label,
          String(month.planned),
          String(month.plannedDone),
          percentLabel(month.adherencePct),
        ]),
      }}
    >
      <div className="h-56 sm:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={months} margin={{ left: -16, right: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} tickFormatter={shortMonth} interval="preserveStartEnd" />
            <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} tickFormatter={(value: number) => `${value} %`} />
            <Tooltip formatter={(value: unknown) => [percentLabel(Number(value)), 'Adhérence']} />
            <Bar dataKey="adherencePct" name="Adhérence" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFigure>
  )
}

function RetentionContent({ retention, truncated }: { retention: CoachRetention; truncated: boolean }) {
  const ninety = retention.milestones.find((milestone) => milestone.days === 90)
  const hasPlanned = retention.months.some((month) => month.planned > 0)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon={<Target className="size-4" />}
          label="Rétention à 90 jours"
          value={percentLabel(ninety?.ratePct ?? null)}
          sub={ninety && ninety.eligible > 0 ? `${ninety.retained} sur ${ninety.eligible} clients` : 'Pas encore de recul'}
          tone="primary"
        />
        <StatCard
          icon={<CalendarClock className="size-4" />}
          label="Durée moyenne de suivi"
          value={retention.averageFollowDays == null ? '—' : formatFollowDuration(retention.averageFollowDays)}
          sub={`${retention.clientCount} client${retention.clientCount > 1 ? 's' : ''} suivi${retention.clientCount > 1 ? 's' : ''}`}
          tone="secondary"
        />
        <StatCard
          icon={<HeartPulse className="size-4" />}
          label="Adhérence moyenne"
          value={percentLabel(retention.adherencePct)}
          sub={`Sur ${RETENTION_MONTHS} mois`}
          tone="accent"
        />
        <StatCard
          icon={<ShieldAlert className="size-4" />}
          label="Clients à risque"
          value={String(retention.atRiskCount)}
          sub={retention.atRiskHighCount > 0 ? `Dont ${retention.atRiskHighCount} prioritaire${retention.atRiskHighCount > 1 ? 's' : ''}` : 'Aucun prioritaire'}
          tone="purple"
        />
      </div>

      <div className="rounded-2xl bg-surface2 p-4" data-testid="retention-milestones">
        <h3 className="text-sm font-bold">Taux de rétention</h3>
        <ul className="mt-2 flex flex-wrap gap-2">
          {retention.milestones.map((milestone) => (
            <li key={milestone.days}>
              <Pill tone={milestone.ratePct == null ? 'default' : 'accent'}>
                {`${milestone.days} jours : ${percentLabel(milestone.ratePct)}`}
                {milestone.eligible > 0 ? ` (${milestone.retained}/${milestone.eligible})` : ''}
              </Pill>
            </li>
          ))}
        </ul>
        <Definitions
          items={[
            'Part des clients arrivés depuis au moins 30, 60 ou 90 jours qui étaient encore suivis 30, 60 ou 90 jours après leur arrivée.',
            "L'arrivée correspond à la date d'invitation ; le départ, à l'archivage du client. La durée moyenne court jusqu'à aujourd'hui pour les clients encore suivis.",
          ]}
        />
      </div>

      <div className="rounded-2xl bg-surface2 p-4">
        <h3 className="text-sm font-bold">Clients par mois</h3>
        <ClientsByMonthChart months={retention.months} />
        <Definitions
          items={[
            'Un client est compté actif ce mois-ci s’il a fait au moins une séance.',
            'En pause : client toujours suivi, sans aucune séance dans le mois.',
            'Activité non visible : client archivé depuis. Ses séances ne vous sont plus accessibles après l’archivage.',
            'Partis : clients archivés dans le mois. Les invitations sans réponse ne sont pas comptées.',
          ]}
        />
      </div>

      <div className="rounded-2xl bg-surface2 p-4">
        <h3 className="text-sm font-bold">Adhérence par mois</h3>
        {hasPlanned ? (
          <AdherenceChart months={retention.months} />
        ) : (
          <p className="mt-2 text-sm text-text2">
            Aucune séance prévue sur la période. Planifiez un programme daté pour suivre l’adhérence.
          </p>
        )}
        <Definitions
          items={[
            'Adhérence : séances prévues faites ÷ séances prévues, sur les jours passés des programmes datés de vos clients actuels.',
            'Une séance compte comme faite si elle a été lancée depuis le programme, ou si une séance libre a eu lieu le même jour, la veille ou le lendemain.',
          ]}
        />
      </div>

      <div className="flex flex-col gap-2 rounded-2xl bg-surface2 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">
          {retention.atRiskCount === 0
            ? 'Aucun client actuel ne montre de signe de décrochage.'
            : `${retention.atRiskCount} client${retention.atRiskCount > 1 ? 's' : ''} à risque : inactivité, séances prévues manquées, fréquence en baisse ou programme terminé.`}
        </p>
        <Link
          to="/coach"
          hash="qui-a-besoin-de-vous"
          className="inline-flex min-h-11 shrink-0 items-center font-semibold text-brand-accent underline-offset-4 hover:underline"
          data-testid="retention-watchlist-link"
        >
          Voir qui a besoin de vous
        </Link>
      </div>

      {truncated ? (
        <p className="text-xs text-text2" role="note">
          Beaucoup de séances sur la période : seules les plus récentes sont comptées, les premiers mois peuvent être sous-estimés.
        </p>
      ) : null}
    </div>
  )
}

/** Section « Rétention » de la page Statistiques (SPEC-COACH-015, partiel). */
export function CoachRetentionSection() {
  const { retention, truncated, isLoading, error, refetch } = useCoachRetention()

  return (
    <section
      aria-labelledby="coach-retention-title"
      className="rounded-[20px] bg-surface p-4 sm:p-5"
      data-testid="coach-retention"
    >
      <div className="flex items-start justify-between gap-3 pb-3">
        <div className="min-w-0">
          <h2 id="coach-retention-title" className="font-display text-lg font-black">
            Rétention
          </h2>
          <p className="text-sm text-text2">
            Qui reste, qui décroche et qui part, sur les {RETENTION_MONTHS} derniers mois. Calculé à partir de vos
            relations clients, des séances et des programmes : jamais de nutrition ni de poids.
          </p>
        </div>
        <CoachHelpLink slug="statistiques" label="la rétention de vos clients" />
      </div>

      {isLoading ? <ListSkeleton variant="rows" rows={4} label="Chargement de la rétention" /> : null}

      {!isLoading && error ? (
        <QueryErrorState
          error={error}
          onRetry={refetch}
          fallbackMessage="Impossible de calculer la rétention."
          className="bg-surface2"
        />
      ) : null}

      {!isLoading && !error && retention.clientCount === 0 ? (
        <p className="rounded-2xl bg-surface2 p-4 text-sm text-text2" data-testid="retention-empty">
          Pas encore de client suivi. La rétention s’affichera dès qu’un client aura accepté votre invitation.
        </p>
      ) : null}

      {!isLoading && !error && retention.clientCount > 0 ? (
        <RetentionContent retention={retention} truncated={truncated} />
      ) : null}
    </section>
  )
}
