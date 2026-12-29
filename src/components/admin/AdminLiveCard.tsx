import { Flag } from 'lucide-react'

import { CARD, Notice, SwitchRow } from '@/components/group-class/class-ui'
import { REPORT_REASONS } from '@/components/group-class/live/ReportSheet'
import { Button } from '@/components/ui/button'
import { useLiveAdmin } from '@/hooks/useCoachGroupClasses'
import { describeCoachError } from '@/lib/group-class/errors'
import { formatDay } from '@/lib/group-class/format'

/** Live : ouverture, quota gratuit du mois, signalements à traiter. */
export function AdminLiveCard() {
  const { query, update } = useLiveAdmin()
  const live = query.data
  const error = update.error ?? query.error
  const close = live ? live.month_gb >= live.limit_gb * 0.8 : false

  return (
    <section className={CARD} data-testid="admin-live">
      <div>
        <h2 className="text-base font-bold">Cours en direct</h2>
        <p className="text-[13px] text-text2">Fermé, seul un administrateur peut publier un live, pour l’essayer.</p>
      </div>
      {live ? (
        <>
          {live.ready ? null : (
            <Notice tone="warning">
              Les identifiants Cloudflare Realtime manquent dans Nhost : personne ne peut publier de live.
            </Notice>
          )}
          <SwitchRow
            id="live-enabled"
            label="Ouvert aux coachs abonnés"
            checked={live.enabled}
            disabled={update.isPending}
            onChange={(enabled) => update.mutate({ enabled })}
          />
          <Notice tone={close ? 'warning' : 'default'}>
            {Math.round(live.month_gb)} Go estimés ce mois-ci sur {live.limit_gb}. Au-delà, plus aucun live ne démarre
            jusqu’au mois suivant.
          </Notice>
          {live.reports.length > 0 ? (
            <ul aria-label="Signalements">
              {live.reports.map((report) => (
                <li key={report.id} className="flex flex-col gap-1.5 border-t border-line py-3 text-sm">
                  <p className="flex items-center gap-2 font-bold">
                    <Flag className="size-4 text-flame" aria-hidden />
                    {REPORT_REASONS[report.reason]}
                  </p>
                  <p className="text-text2">
                    {[
                      report.target_role === 'coach' ? 'Coach signalé' : `Participant signalé : ${report.target ?? 'inconnu'}`,
                      report.class_title,
                      report.starts_at && report.time_zone ? formatDay(report.starts_at, report.time_zone) : null,
                      `coach ${report.coach_name ?? 'supprimé'}${report.coach_email ? ` (${report.coach_email})` : ''}`,
                      report.reporter ? `par ${report.reporter}` : null,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  {report.details ? <p>« {report.details} »</p> : null}
                  <Button
                    variant="tonal"
                    size="sm"
                    className="self-start"
                    disabled={update.isPending}
                    onClick={() => update.mutate({ handled_report: report.id })}
                  >
                    Marquer comme traité
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-text2">Aucun signalement à traiter.</p>
          )}
        </>
      ) : null}
      {error ? (
        <Notice role="alert" tone="warning">
          {describeCoachError(error)}
        </Notice>
      ) : null}
    </section>
  )
}
