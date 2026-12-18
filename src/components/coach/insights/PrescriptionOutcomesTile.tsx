import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useMemo, useState } from 'react'

import { Eyebrow, InsightTile } from './ClientInsightTiles'
import { RC } from '@/components/workout/recap/colors'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  usePrescribedWorkoutOutcomes,
  type PrescribedWorkoutOutcome,
} from '@/hooks/useCoachPrograms'
import { parseProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import {
  PAIN_SIGNAL_DAYS,
  diffPrescribedVsDone,
  latestPainWorkout,
  type DiffBadge,
  type PrescriptionDiff,
} from '@/lib/coach/prescription-diff'

type Outcome = { workout: PrescribedWorkoutOutcome; diff: PrescriptionDiff }

const BADGE_COLOR: Record<DiffBadge['tone'], string> = {
  neutral: RC.text2,
  warn: RC.gold,
  pain: RC.pink,
}

/** Prévu / fait des séances coach : pastille conforme / adaptée, signal douleur, détail. */
export function PrescriptionOutcomesTile({
  athleteId,
  programId,
}: {
  athleteId?: string
  programId?: string
}) {
  const { data: workouts, error } = usePrescribedWorkoutOutcomes({ athleteId, programId })
  const [open, setOpen] = useState<Outcome | null>(null)

  const outcomes = useMemo<Outcome[]>(
    () =>
      (workouts ?? []).flatMap((workout) => {
        const snapshot = parseProgramTemplateSnapshot(workout.program_session?.template_snapshot)
        return snapshot ? [{ workout, diff: diffPrescribedVsDone(snapshot, workout.workout_exercises) }] : []
      }),
    [workouts],
  )
  const pain = useMemo(() => latestPainWorkout(workouts ?? [], new Date()), [workouts])

  if (error || outcomes.length === 0) {
    return null
  }

  return (
    <InsightTile span={2} testId="client-tile-prescription-outcomes">
      <Eyebrow>Prévu / fait</Eyebrow>
      {pain ? (
        <button
          type="button"
          className="mt-2 w-full rounded-lg px-3 py-2 text-left text-[13px] font-semibold"
          style={{ background: 'color-mix(in srgb, var(--recap-pink) 16%, transparent)', color: RC.pink }}
          onClick={() => {
            const target = outcomes.find((o) => o.workout.id === pain.id)
            if (target) setOpen(target)
          }}
          data-testid="pain-signal"
        >
          Douleur signalée · {format(new Date(pain.started_at), 'EEE d MMM', { locale: fr })}
          <span style={{ color: RC.text2, fontWeight: 500 }}> (moins de {PAIN_SIGNAL_DAYS} j)</span>
        </button>
      ) : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
        {outcomes.slice(0, 6).map((outcome) => (
          <button
            key={outcome.workout.id}
            type="button"
            onClick={() => setOpen(outcome)}
            style={{ display: 'grid', gridTemplateColumns: '64px minmax(0,1fr) auto', gap: 10, alignItems: 'center', fontSize: 13, textAlign: 'left' }}
            data-testid="prescription-outcome-row"
          >
            <span style={{ color: RC.text3 }}>
              {format(new Date(outcome.workout.started_at), 'EEE d', { locale: fr })}
            </span>
            <span style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {outcome.workout.title || 'Séance'}
              {outcome.workout.program_session ? (
                <span style={{ color: RC.text3, fontWeight: 500 }}> · S{outcome.workout.program_session.week_index + 1}</span>
              ) : null}
            </span>
            <span
              style={{ color: outcome.diff.status === 'conforme' ? RC.green : RC.goldText, fontWeight: 600 }}
            >
              {outcome.diff.status === 'conforme' ? 'Conforme' : 'Adaptée'}
            </span>
          </button>
        ))}
      </div>
      <Dialog open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        <DialogContent className="max-w-xl">
          {open ? (
            <>
              <DialogHeader>
                <DialogTitle>{open.workout.title || 'Séance'}</DialogTitle>
                <DialogDescription>
                  {format(new Date(open.workout.started_at), 'EEEE d MMMM', { locale: fr })} ·{' '}
                  {open.diff.status === 'conforme' ? 'Conforme' : 'Adaptée'}
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm" data-testid="prescription-diff">
                <p className="text-xs font-semibold uppercase text-text2">Prévu</p>
                <p className="text-xs font-semibold uppercase text-text2">Fait</p>
                {open.diff.rows.map((row, index) => (
                  <div key={index} className="contents">
                    <div>
                      <p className="font-semibold">{row.prescribedName ?? '—'}</p>
                      <p className="text-text2">{row.prescribedLabel}</p>
                    </div>
                    <div>
                      <p className="font-semibold">{row.doneName ?? '—'}</p>
                      <p className="text-text2">{row.doneLabel}</p>
                      {row.badges.length ? (
                        <p className="mt-0.5 flex flex-wrap gap-1.5 text-xs font-semibold">
                          {row.badges.map((badge) => (
                            <span key={badge.label} style={{ color: BADGE_COLOR[badge.tone] }}>
                              {badge.label}
                            </span>
                          ))}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </InsightTile>
  )
}
