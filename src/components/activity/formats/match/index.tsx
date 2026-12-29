import type { ActivityFormatDefinition, FieldsProps, LiveProps, RecapProps } from '@/components/activity/formats/contract'
import {
  buildMatchResult,
  countSides,
  draftPoints,
  matchFieldsError,
  matchPoints,
  matchScore,
  matchSummary,
  POINT,
  type Side,
} from '@/components/activity/formats/match/logic'
import { LiveActionButton, RecapCard } from '@/components/activity/parts'
import { Input } from '@/components/ui/input'
import { formatClock } from '@/lib/activity/format'
import type { ActivityView } from '@/lib/activity/types'
import { cn } from '@/lib/utils'

/** Film du match : nos points en haut, les leurs en bas. */
function Film({ points }: { points: readonly Side[] }) {
  const step = 100 / Math.max(points.length, 12)
  return (
    <svg viewBox="0 0 100 34" className="w-full" aria-hidden>
      {points.map((side, index) => (
        <rect
          key={index}
          x={index * step}
          y={side === 'us' ? 0 : 18}
          width={step * 0.78}
          height="16"
          rx={Math.min(2, step * 0.3)}
          fill={side === 'us' ? 'var(--sport)' : 'var(--line-strong)'}
        />
      ))}
    </svg>
  )
}

function ScoreHalf({ label, value, highlighted, disabled, onClick }: {
  label: string
  value: number
  highlighted?: boolean
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={`${label}, ${value}. Ajouter un point`}
      onClick={onClick}
      className={cn(
        'grid min-h-[132px] flex-1 place-content-center rounded-[28px] text-center transition-transform active:scale-[0.97] motion-reduce:active:scale-100',
        'outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus disabled:opacity-60',
        highlighted ? 'bg-(--sport) text-bg' : 'bg-surface',
      )}
    >
      <span className="block text-[88px] font-bold leading-none tracking-[-0.04em]">{value}</span>
      <span className="mt-1 block text-base font-semibold">{label}</span>
    </button>
  )
}

function Live({ draft, seconds, paused, mark }: LiveProps) {
  const { us, them } = countSides(draftPoints(draft))
  return (
    <>
      <p className="text-center text-[28px] font-bold">{formatClock(seconds)}</p>
      <div className="flex flex-1 flex-col gap-3">
        <ScoreHalf label="Nous" value={us} highlighted disabled={paused} onClick={() => mark(POINT, 'us')} />
        <ScoreHalf label="Eux" value={them} disabled={paused} onClick={() => mark(POINT, 'them')} />
      </div>
    </>
  )
}

function LiveAction({ draft, undoMark }: LiveProps) {
  return (
    <LiveActionButton disabled={draftPoints(draft).length === 0} onClick={() => undoMark(POINT)}>
      Annuler
    </LiveActionButton>
  )
}

function ScoreField({ id, label, value, onChange }: { id: string; label: string; value: unknown; onChange: (value: string) => void }) {
  return (
    <div className="flex-1 space-y-2">
      <label htmlFor={id} className="block text-sm text-text2">
        {label}
      </label>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        maxLength={3}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
      />
    </div>
  )
}

function Fields({ fields, onChange }: FieldsProps) {
  return (
    <fieldset>
      <legend className="text-base font-bold">
        Score final <span className="text-sm font-normal text-text2">(facultatif)</span>
      </legend>
      <div className="mt-2 flex gap-3">
        <ScoreField id="match-us" label="Nous" value={fields.us} onChange={(us) => onChange({ us })} />
        <ScoreField id="match-them" label="Eux" value={fields.them} onChange={(them) => onChange({ them })} />
      </div>
    </fieldset>
  )
}

/** Sans point noté, un film neutre. */
const PLAIN_FILM: Side[] = ['us', 'them', 'us', 'us', 'them', 'us', 'them', 'them', 'us', 'us', 'them', 'us']

function Imprint({ activity, size }: { activity: ActivityView; size: number }) {
  const points = matchPoints(activity)
  return (
    <div style={{ width: size }}>
      <Film points={points.length > 0 ? points : PLAIN_FILM} />
    </div>
  )
}

function Recap({ activity }: RecapProps) {
  const points = matchPoints(activity)
  if (points.length === 0) return null
  return (
    <RecapCard title="Le film du match">
      <Film points={points} />
      <p className="mt-3 text-sm text-text2">En haut vos points, en bas les leurs.</p>
    </RecapCard>
  )
}

export const matchFormat: ActivityFormatDefinition = {
  format: 'match',
  color: 'var(--fat)',
  Live,
  LiveAction,
  Fields,
  fieldsError: matchFieldsError,
  Imprint,
  Recap,
  buildResult: buildMatchResult,
  summary: matchSummary,
  stats: (activity) => {
    const score = matchScore(activity)
    return score ? [{ label: 'Score', value: `${score.us} à ${score.them}` }] : []
  },
}
