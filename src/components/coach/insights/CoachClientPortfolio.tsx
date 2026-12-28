import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import { RISK_COLORS, RISK_TEXT_COLORS } from '@/components/coach/insights/risk-colors'
import { RC } from '@/components/workout/recap/colors'
import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import { formatRelativeWorkoutDate } from '@/lib/coach/client-dashboard'
import { RISK_LABELS } from '@/lib/coach/client-insights'
import type { PortfolioRow } from '@/lib/coach/client-portfolio'

function WeeklyBars({ values }: { values: number[] }) {
  const max = Math.max(1, ...values)
  return (
    <svg width={8 * 9} height={28} aria-label={`Séances par semaine : ${values.join(', ')}`} role="img">
      {values.map((value, index) => {
        const h = 3 + (value / max) * 25
        return (
          <rect
            key={index}
            x={index * 9}
            y={28 - h}
            width={6}
            height={h}
            rx={2}
            style={{ fill: index === values.length - 1 ? RC.gold : value > 0 ? RC.text3 : RC.inset }}
          />
        )
      })}
    </svg>
  )
}

function Cell({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className} style={{ minWidth: 0 }}>
      <span className="sr-only">{label} : </span>
      {children}
    </div>
  )
}

export function CoachClientPortfolio({ rows }: { rows: PortfolioRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="rcp-tile" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <p style={{ color: RC.text2, fontSize: 14 }}>Aucun client actif pour le moment.</p>
        <Button variant="pill" className="mt-4" asChild>
          <Link to="/coach/clients">Inviter un client</Link>
        </Button>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }} data-testid="coach-portfolio">
      <div className="rcp-prow rcp-row-h" aria-hidden>
        <span>Client</span>
        <span>Statut</span>
        <span>Dernière séance</span>
        <span>8 semaines</span>
        <span>Assiduité</span>
        <span>Diète 7 j</span>
        <span />
      </div>
      {rows.map((row) => {
        const color = RISK_COLORS[row.risk.level]
        const topSignal = row.isSelf ? null : row.risk.signals[0]
        return (
          <Link
            key={row.athleteId}
            to="/coach/clients/$athleteId"
            params={{ athleteId: row.athleteId }}
            className="rcp-prow"
            data-risk={row.isSelf ? undefined : row.risk.level}
            data-self={row.isSelf ? 'true' : undefined}
            data-testid="coach-portfolio-row"
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <span style={{ fontWeight: 700, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {row.label}
                </span>
                {row.isSelf ? (
                  <Pill tone="primary" className="shrink-0 text-xs">
                    Moi-même
                  </Pill>
                ) : null}
              </div>
              <div className="rcp-tl" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {topSignal ? topSignal.detail : row.programName ?? 'Sans programme assigné'}
              </div>
            </div>
            <Cell label="Statut">
              {row.isSelf ? (
                <span style={{ fontSize: 13, color: RC.text3 }}>Mon profil sportif</span>
              ) : (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13, color: RISK_TEXT_COLORS[row.risk.level] }}>
                <i style={{ width: 8, height: 8, borderRadius: 4, background: color, display: 'inline-block' }} />
                {RISK_LABELS[row.risk.level]}
                <span style={{ color: RC.text3, fontWeight: 600 }}>{row.risk.score}</span>
              </span>
              )}
            </Cell>
            <Cell label="Dernière séance" className="rcp-row-x">
              <span style={{ fontSize: 13 }}>{formatRelativeWorkoutDate(row.lastWorkoutAt)}</span>
            </Cell>
            <Cell label="Séances sur 8 semaines" className="rcp-row-x">
              <WeeklyBars values={row.weeklySessions} />
            </Cell>
            <Cell label="Assiduité 28 jours" className="rcp-row-x">
              <span style={{ fontSize: 13, fontWeight: 700 }}>{row.adherenceRate == null ? '—' : `${row.adherenceRate} %`}</span>
            </Cell>
            <Cell label="Jours de diète saisis sur 7" className="rcp-row-x">
              <span style={{ display: 'inline-flex', gap: 3 }} aria-hidden>
                {Array.from({ length: 7 }, (_, i) => (
                  <i
                    key={i}
                    style={{ width: 8, height: 14, borderRadius: 2, display: 'inline-block', background: i < row.dietDaysLast7 ? RC.green : RC.inset }}
                  />
                ))}
              </span>
              <span className="sr-only">{row.dietDaysLast7} / 7</span>
            </Cell>
            <ChevronRight className="rcp-row-x size-4" style={{ color: RC.text3 }} aria-hidden />
          </Link>
        )
      })}
    </div>
  )
}
