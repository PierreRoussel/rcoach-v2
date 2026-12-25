import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { Pill } from '@/design-system'
import {
  PERSONAL_RECORD_LABELS,
  personalRecordInstanceKey,
  type PersonalRecordHit,
} from '@/lib/stats/personal-records'
import { ambiguousExerciseIds } from '@/lib/workout/exercise-labels'
import { formatSetPerformanceSummary } from '@/lib/workout/format-set-performance'

type WorkoutPersonalRecordsListProps = {
  records: PersonalRecordHit[]
}

export function WorkoutPersonalRecordsList({ records }: WorkoutPersonalRecordsListProps) {
  if (records.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Aucun record personnel sur cette séance.
      </p>
    )
  }

  const ambiguousIds = ambiguousExerciseIds(records)

  return (
    <ul className="space-y-2">
      {records.map((record) => {
        const performance = formatSetPerformanceSummary(
          record,
          { includeRpe: false, addedLoad: record.isAddedLoad },
        )

        return (
          <li
            key={`${personalRecordInstanceKey(record)}-${record.weightKg}-${record.reps}-${record.durationSeconds}`}
            className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-soft-primary/30 px-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-black text-foreground">
                <DisplayExerciseName
                  name={record.exerciseName}
                  nameFr={record.exerciseNameFr}
                  exerciseId={record.exerciseId}
                  equipment={record.equipment}
                  disambiguate={ambiguousIds.has(record.exerciseId)}
                />
              </p>
              <p className="font-data text-xs text-muted-foreground">{performance}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              {record.kinds.map((kind) => (
                <Pill key={kind} tone="solid-accent">
                  {PERSONAL_RECORD_LABELS[kind]}
                </Pill>
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
