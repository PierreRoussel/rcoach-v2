import { Link } from '@tanstack/react-router'
import { Clock, HeartPulse, Sparkles, Unlink, Watch } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { AdjustTimesSheet } from '@/components/group-class/recap/AdjustTimesSheet'
import { HeartCurves, VisitTrend, ZoneBars } from '@/components/group-class/recap/charts'
import { Button } from '@/components/ui/button'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { BentoTile } from '@/components/workout/recap/RecapTiles'
import { useDetachGroupClassWorkout, useSaveWorkoutFeedback } from '@/hooks/useGroupClassBookings'
import { isAndroidNative } from '@/lib/health/health-connect-bridge'
import { isHealthConnectSyncEnabled } from '@/lib/health/health-connect-preferences'
import { AFTER_CLASS_WINDOW_MS, freeSeats } from '@/lib/group-class/booking'
import {
  deltaLabel,
  feelingNote,
  heartRateDeadlineLabel,
  type ClassComparison,
  type LinkedClassWorkout,
} from '@/lib/group-class/compare'
import { describeClassError } from '@/lib/group-class/errors'
import { capitalize, formatDay, formatDayShort, formatTime } from '@/lib/group-class/format'
import { seatsLeft } from '@/lib/group-class/labels'
import { programLines } from '@/lib/group-class/program'
import type { RecapModel } from '@/lib/workout/recap-metrics'

type Props = {
  workout: { id: string; started_at: string; ended_at: string | null }
  model: RecapModel
  context: LinkedClassWorkout
  comparison: ClassComparison
}

const onError = (error: unknown) => toast.error(describeClassError(error))

/** Cœur, zones et tendance, comparés à la dernière venue. Rien sans cardio, jamais de zéro. */
export function ClassHeartTiles({ model, context, comparison }: Omit<Props, 'workout'>) {
  const heart = model.heart ?? model.heartSummary
  const { reference, referenceLabel, avgDelta, maxDelta, trend } = comparison
  if (!heart) return null
  return (
    <>
      <BentoTile span={2} testId="class-recap-heart">
        <h2 className="rcp-eb" style={{ color: 'var(--recap-pink)' }}>
          Cœur
        </h2>
        <div className="rcp-tv">
          {heart.avgBpm}
          <small> bpm de moyenne</small>
        </div>
        {avgDelta !== null ? <p className="rcp-class-note">{deltaLabel(avgDelta, referenceLabel)}</p> : null}
        {comparison.curve ? (
          <div className="mt-2">
            <HeartCurves now={comparison.curve} before={comparison.referenceCurve} beforeLabel={referenceLabel} />
          </div>
        ) : null}
        {reference ? (
          <p className="rcp-class-line">
            <span>
              Maximum <b>{heart.maxBpm} bpm</b>
            </span>
            {maxDelta !== null ? <span>{deltaLabel(maxDelta)}</span> : null}
          </p>
        ) : context.visit_count <= 1 ? (
          <p className="rcp-class-info">
            <Sparkles aria-hidden />
            Première venue à ce cours. La prochaine fois, tu verras l’écart ici.
          </p>
        ) : null}
      </BentoTile>
      {model.heart ? (
        <BentoTile span={2} testId="class-recap-zones" style={{ gap: 10 }}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="rcp-class-title">Temps par zone</h2>
            {comparison.referenceZones ? (
              <span className="rcp-class-note">cette fois / {referenceLabel}</span>
            ) : null}
          </div>
          <ZoneBars now={model.heart.zoneMinutes} before={comparison.referenceZones} />
        </BentoTile>
      ) : null}
      {trend ? (
        <BentoTile span={2} testId="class-recap-trend">
          <h2 className="rcp-class-title">Tes {trend.length} dernières venues</h2>
          <p className="rcp-class-note">Fréquence moyenne, en bpm</p>
          <VisitTrend points={trend} dayLabel={(iso) => formatDayShort(iso, context.time_zone)} />
        </BentoTile>
      ) : null}
    </>
  )
}

/** Sans cardio sur Android : inviter à relier la montre, ou dire qu'on l'attend encore. */
export function MissingHeartTile({ workout, context }: Pick<Props, 'workout' | 'context'>) {
  const [now] = useState(() => Date.now())
  if (!isAndroidNative() || !workout.ended_at) return null
  if (now > Date.parse(workout.ended_at) + AFTER_CLASS_WINDOW_MS) return null
  if (isHealthConnectSyncEnabled()) {
    return (
      <BentoTile span={2}>
        <p className="rcp-class-info" style={{ marginTop: 0 }}>
          <Watch aria-hidden />
          <span>
            <b>Le cardio de ta montre n’est pas encore arrivé.</b> RCoach réessaie à chaque ouverture, jusqu’au{' '}
            {heartRateDeadlineLabel(workout.ended_at, AFTER_CLASS_WINDOW_MS, context.time_zone)}.
          </span>
        </p>
      </BentoTile>
    )
  }
  return (
    <BentoTile span={2} style={{ gap: 12 }}>
      <p className="rcp-class-info" style={{ marginTop: 0 }}>
        <HeartPulse aria-hidden />
        <span>
          <b>Ajouter mon cardio</b>
          <br />
          RCoach lit ta montre avec Health Connect, si tu l’autorises.
        </span>
      </p>
      <Link to="/app/profile" className="rcp-class-button">
        Autoriser la lecture
      </Link>
    </BentoTile>
  )
}

export function FeelingTile({ workout, context, comparison }: Omit<Props, 'model'>) {
  const save = useSaveWorkoutFeedback()
  const effort = save.isPending || save.isSuccess ? save.variables.perceivedEffort : context.perceived_effort
  const previous = comparison.reference ?? context.previous.find((visit) => visit.perceived_effort !== null) ?? null
  const note =
    effort === null
      ? null
      : feelingNote({ effort, avgDelta: comparison.avgDelta, previous, timeZone: context.time_zone })
  return (
    <BentoTile span={2} testId="class-recap-feeling" style={{ gap: 12 }}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="rcp-class-title" id="class-feeling">
          Ton ressenti
        </h2>
        <span className="rcp-class-note">{effort ? `${effort} sur 10` : 'Facultatif'}</span>
      </div>
      <div role="group" aria-labelledby="class-feeling" className="rcp-class-scale">
        {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={effort === value}
            aria-label={`${value} sur 10`}
            onClick={() => save.mutate({ workoutId: workout.id, perceivedEffort: value }, { onError })}
          >
            {value}
          </button>
        ))}
      </div>
      <p className="rcp-class-note flex justify-between">
        <span>1, très facile</span>
        <span>10, maximal</span>
      </p>
      {note ? <p className="rcp-class-info">{note}</p> : null}
      <p className="rcp-class-note">Personne d’autre ne le voit.</p>
    </BentoTile>
  )
}

export function ProgramTile({ context }: Pick<Props, 'context'>) {
  const lines = programLines(context.content_snapshot)
  if (lines.length === 0) return null
  return (
    <BentoTile span={2} style={{ gap: 10 }}>
      <h2 className="rcp-class-title">Au programme</h2>
      <p className="rcp-class-note">
        Prévu par {context.coach_name ?? 'le coach'}, non compté comme réalisé.
      </p>
      <ul className="flex flex-col gap-2 text-sm">
        {lines.map((line, index) => (
          <li key={`${line.exerciseId}-${index}`} className="flex justify-between gap-3">
            <DisplayExerciseName exerciseId={line.exerciseId} name={line.name} />
            <span className="rcp-class-note shrink-0">{line.detail}</span>
          </li>
        ))}
      </ul>
    </BentoTile>
  )
}

/** Réserver la suivante, corriger les horaires, détacher. */
export function ClassRecapFooter({ workout, context, onLeave }: Pick<Props, 'workout' | 'context'> & { onLeave: () => void }) {
  const [adjusting, setAdjusting] = useState(false)
  const [detaching, setDetaching] = useState(false)
  const detach = useDetachGroupClassWorkout()
  const next = context.next
  const nextBooked = next?.my_status === 'confirmed' || next?.my_status === 'waitlisted'
  const free = next ? freeSeats(next) : 0
  return (
    <>
      {next ? (
        <BentoTile span={2} style={{ gap: 10 }}>
          <div>
            <h2 className="rcp-class-title">{capitalize(formatDay(next.starts_at, next.time_zone))}</h2>
            <p className="rcp-class-note">
              {formatTime(next.starts_at, next.time_zone)},{' '}
              {nextBooked ? 'déjà réservé' : free > 0 ? seatsLeft(free) : 'complet'}
            </p>
          </div>
          {nextBooked ? (
            <Link to="/app/cours/$sessionId" params={{ sessionId: next.id }} className="rcp-class-button">
              Voir ma réservation
            </Link>
          ) : (
            <Link
              to="/cours/$token"
              params={{ token: next.share_token }}
              search={{ seance: next.id }}
              className="rcp-class-button rcp-class-button-main"
            >
              {free > 0 ? 'Réserver la suivante' : 'Voir les prochaines dates'}
            </Link>
          )}
        </BentoTile>
      ) : null}
      {workout.ended_at ? (
        <button type="button" className="rcp-class-ghost rcp-span2" onClick={() => setAdjusting(true)}>
          <Clock aria-hidden />
          Ajuster les horaires
        </button>
      ) : null}
      <button type="button" className="rcp-class-ghost rcp-span2" onClick={() => setDetaching(true)}>
        <Unlink aria-hidden />
        Détacher du cours
      </button>
      {adjusting && workout.ended_at ? (
        <AdjustTimesSheet
          workout={{ id: workout.id, started_at: workout.started_at, ended_at: workout.ended_at }}
          timeZone={context.time_zone}
          onClose={() => setAdjusting(false)}
        />
      ) : null}
      <ClassSheet
        open={detaching}
        onOpenChange={setDetaching}
        title="Détacher cette séance du cours ?"
        description="Elle reste dans ton historique, sans lien avec le cours ni comparaison avec tes autres venues."
      >
        <Button variant="pill" onClick={() => setDetaching(false)}>
          Garder le lien
        </Button>
        <Button
          variant="tonal"
          disabled={detach.isPending}
          onClick={() =>
            detach.mutate(workout.id, {
              onSuccess: () => {
                toast.success('Séance détachée du cours.')
                setDetaching(false)
                onLeave()
              },
              onError,
            })
          }
        >
          {detach.isPending ? 'Détachement…' : 'Détacher'}
        </Button>
      </ClassSheet>
    </>
  )
}
