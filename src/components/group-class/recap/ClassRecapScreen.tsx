import { Check, Users } from 'lucide-react'

import {
  ClassHeartTiles,
  ClassRecapFooter,
  FeelingTile,
  MissingHeartTile,
  ProgramTile,
} from '@/components/group-class/recap/ClassRecapSections'
import { RC } from '@/components/workout/recap/colors'
import { WatchIcon } from '@/components/workout/recap/icons'
import { RecapScreenShell } from '@/components/workout/recap/RecapScreenShell'
import { BentoGrid } from '@/components/workout/recap/RecapTiles'
import { SegmentRing } from '@/components/workout/recap/SegmentRing'
import { RecapTopBar } from '@/components/workout/recap/WorkoutRecapScreen'
import { deltaLabel, type ClassComparison, type LinkedClassWorkout } from '@/lib/group-class/compare'
import { formatTime } from '@/lib/group-class/format'
import { formatMinutesPrime, formatScore, levelLabel, type RecapModel } from '@/lib/workout/recap-metrics'

/** Récap d'un cours sans série notée : l'effort et le cœur, ou simplement « séance faite ». */
export function ClassRecapScreen({
  workout,
  model,
  context,
  comparison,
  onClose,
  onShare,
}: {
  workout: { id: string; started_at: string; ended_at: string | null }
  model: RecapModel
  context: LinkedClassWorkout
  comparison: ClassComparison
  onClose: () => void
  onShare: () => void
}) {
  const heart = model.heart ?? model.heartSummary
  const strip: Array<[string, string]> = heart
    ? [
        [formatMinutesPrime(model.durationSeconds), 'durée'],
        [String(heart.avgBpm), 'bpm moy.'],
        [String(heart.maxBpm), 'bpm max'],
      ]
    : [
        [formatMinutesPrime(model.durationSeconds), 'durée'],
        [formatTime(workout.started_at, context.time_zone), 'début'],
        [String(context.visit_count), context.visit_count > 1 ? 'venues au cours' : 'venue au cours'],
      ]
  const chips = (
    <div className="flex flex-wrap justify-center gap-2">
      <span className="rcp-chip">
        <Users className="size-3.5" aria-hidden />
        {context.coach_name ? `Cours avec ${context.coach_name}` : 'Cours collectif'}
      </span>
      {heart ? (
        <span className="rcp-chip">
          <WatchIcon />
          Montre connectée
        </span>
      ) : null}
    </div>
  )

  return (
    <RecapScreenShell testId="class-recap-screen" wear={model.hasWear} onClose={onClose}>
      <div className="rcp-ph">
        <RecapTopBar model={model} onClose={onClose} onShare={onShare} />
        {model.effort ? (
          <div className="rcp-hero">
            <div className="rcp-ringwrap" style={{ width: 210, height: 210 }}>
              <SegmentRing value={model.effort.score} color={RC.orange} size={210} strokeWidth={16} />
              <div className="rcp-ringv">
                <span className="rcp-eb" style={{ color: RC.orange }}>
                  Effort
                </span>
                <b style={{ fontSize: 58, letterSpacing: '-.03em' }}>{formatScore(model.effort.score)}</b>
                <span>sur 21</span>
              </div>
            </div>
            <p className="rcp-hero-level">{levelLabel('effort', model.effort.score)}</p>
            {comparison.effortDelta !== null ? (
              <p className="rcp-class-note">{deltaLabel(comparison.effortDelta, comparison.referenceLabel)}</p>
            ) : null}
            {chips}
          </div>
        ) : (
          <div className="rcp-hero">
            <span className="rcp-class-check">
              <Check aria-hidden />
            </span>
            <p className="rcp-hero-level">Séance faite</p>
            {chips}
          </div>
        )}
        <div className="rcp-strip" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>
          {strip.map(([value, label]) => (
            <div key={label}>
              <b>{value}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>
        <BentoGrid>
          <ClassHeartTiles model={model} context={context} comparison={comparison} />
          {heart ? null : <MissingHeartTile workout={workout} context={context} />}
          <FeelingTile workout={workout} context={context} comparison={comparison} />
          <ProgramTile context={context} />
          <ClassRecapFooter workout={workout} context={context} onLeave={onClose} />
        </BentoGrid>
      </div>
    </RecapScreenShell>
  )
}
