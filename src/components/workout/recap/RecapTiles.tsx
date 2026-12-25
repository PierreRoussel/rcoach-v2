import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import type { ReactNode } from 'react'

import { formatWorkoutFatEquivalent } from '@/lib/stats/workout-metrics'
import {
  formatKg,
  formatMinSec,
  formatPerformance,
  formatRecordDelta,
  formatScore,
  formatSignedPct,
  goldOpacity,
  type RecapModel,
} from '@/lib/workout/recap-metrics'

import { RC, ZONE_COLORS, ZONE_LABELS, ZONE_NAMES, muscleColor } from './colors'
import { workRestWaffleCells } from './recap-format'
import { DotTimeline } from './DotTimeline'
import { TrophyIcon, UpIcon } from './icons'
import { SegmentRing } from './SegmentRing'
import { StepSparkline } from './StepSparkline'
import { Waffle } from './Waffle'

// ---------------------------------------------------------------------------
// Grille
// ---------------------------------------------------------------------------

export function BentoGrid({ children }: { children: ReactNode }) {
  return <div className="rcp-bento">{children}</div>
}

type BentoTileProps = {
  span?: 1 | 2
  children: ReactNode
  style?: React.CSSProperties
  onClick?: () => void
  label?: string
  testId?: string
}

export function BentoTile({ span = 1, children, style, onClick, label, testId }: BentoTileProps) {
  const className = span === 2 ? 'rcp-tile rcp-span2' : 'rcp-tile'
  if (onClick) {
    return (
      <button type="button" className={className} style={style} onClick={onClick} aria-label={label} data-testid={testId}>
        {children}
      </button>
    )
  }
  return (
    <div className={className} style={style} data-testid={testId}>
      {children}
    </div>
  )
}

function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span className="rcp-eb" style={color ? { color } : undefined}>
      {children}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Tuiles
// ---------------------------------------------------------------------------

export function TonnageTile({ model }: { model: RecapModel }) {
  const history = model.tonnageHistory
  const showBars = history.length > 1
  const max = Math.max(...history)
  const floor = Math.min(...history) * 0.95
  const span = max - floor || 1

  return (
    <BentoTile
      span={2}
      testId="recap-tile-tonnage"
      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}
    >
      <div>
        <Eyebrow>Tonnage</Eyebrow>
        <div className="rcp-tv">
          {formatKg(model.tonnageKg)}
          <small> kg</small>
        </div>
        {model.tonnageChange ? (
          <span
            className="rcp-pill"
            style={
              model.tonnageChange.pct < 0 ? { background: RC.inset, color: RC.text2 } : undefined
            }
          >
            {model.tonnageChange.pct >= 0 ? <UpIcon /> : null}
            {formatSignedPct(model.tonnageChange.pct)} vs{' '}
            {format(new Date(model.tonnageChange.previousDate), 'd MMM', { locale: fr })}
          </span>
        ) : null}
        {model.kcal > 0 ? (
          <div className="rcp-tl" style={{ marginTop: 8 }}>
            {model.kcal} kcal ≈ {formatWorkoutFatEquivalent(model.kcal)} de gras brûlé
          </div>
        ) : null}
      </div>
      {showBars ? (
        <svg width="96" height="54" aria-hidden>
          {history.map((value, index) => {
            const height = 8 + ((value - floor) / span) * 44
            const last = index === history.length - 1
            return (
              <rect
                key={index}
                x={index * 16 + 2}
                y={54 - height}
                width={11}
                height={height}
                rx={3}
                style={{ fill: last ? RC.gold : RC.inset }}
              />
            )
          })}
        </svg>
      ) : null}
    </BentoTile>
  )
}

export function DensityTile({ model }: { model: RecapModel }) {
  const bars = model.densityBars
  const max = Math.max(...bars.map((bar) => bar.tonnage), 0)
  return (
    <BentoTile testId="recap-tile-density">
      <Eyebrow>Densité</Eyebrow>
      <div className="rcp-tv">
        {model.density.unit === 'kg/min'
          ? formatKg(model.density.value)
          : formatScore(model.density.value)}
        <small> {model.density.unit}</small>
      </div>
      {max > 0 ? (
        <svg width="128" height="62" style={{ marginTop: 'auto' }} aria-hidden>
          {bars.map((bar, index) => {
            const height = 6 + (bar.tonnage / max) * 52
            return (
              <rect
                key={index}
                x={index * 26}
                y={62 - height}
                width={20}
                height={height}
                rx={4}
                style={{ fill: RC.gold }}
                opacity={goldOpacity(bar.intensity)}
              />
            )
          })}
        </svg>
      ) : (
        <span style={{ marginTop: 'auto' }} />
      )}
      <span className="rcp-tl">Tonnage par exercice</span>
    </BentoTile>
  )
}

export function HeartTile({ model }: { model: RecapModel }) {
  if (!model.heart) {
    return null
  }
  return (
    <BentoTile testId="recap-tile-heart">
      <Eyebrow color={RC.pink}>Cœur</Eyebrow>
      <div className="rcp-tv">
        {model.heart.maxBpm}
        <small> max</small>
      </div>
      <div style={{ marginTop: 'auto' }}>
        <DotTimeline
          mode="heart"
          width={128}
          height={62}
          radius={1.7}
          perMinute={model.heart.perMinute}
          maxBpm={model.heart.maxBpm}
          maxHeartRate={model.heart.maxHeartRate}
        />
      </div>
      <span className="rcp-tl">{model.heart.minutesZone3Plus} min en zone 3+</span>
    </BentoTile>
  )
}

export function LoadTile({ model }: { model: RecapModel }) {
  return (
    <BentoTile testId="recap-tile-load">
      <Eyebrow>Charge</Eyebrow>
      <div className="rcp-ringwrap">
        <SegmentRing value={model.load.score} color={RC.gold} />
        <div className="rcp-ringv">
          <b>{formatScore(model.load.score)}</b>
          <span>sur 21</span>
        </div>
      </div>
      <span className="rcp-tl">Volume × intensité</span>
    </BentoTile>
  )
}

export function RecordTile({
  model,
  onOpenRecords,
}: {
  model: RecapModel
  onOpenRecords?: () => void
}) {
  const record = model.bestRecord
  const best = record ?? model.bestSet
  const clickable = model.records.length > 1 && onOpenRecords
  const performance = best ? formatPerformance(best) : null
  const recordDelta = record ? formatRecordDelta(record) : null

  return (
    <BentoTile
      testId="recap-tile-record"
      onClick={clickable ? onOpenRecords : undefined}
      label={clickable ? `Voir les ${model.records.length} records` : undefined}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Eyebrow>{record ? 'Record' : 'Meilleure série'}</Eyebrow>
        {record ? (
          // Petit « pop » du trophée + halo (classes cele-*, neutralisées en reduced-motion).
          <span
            className="relative inline-grid place-items-center"
            style={{ color: RC.gold }}
            data-testid="recap-record-trophy"
          >
            <span
              className="cele-pulse pointer-events-none absolute -inset-1.5 rounded-full border-2"
              style={{ borderColor: RC.gold, animationIterationCount: 2 }}
              aria-hidden
            />
            <span className="cele-pop inline-grid" style={{ animationIterationCount: 1 }}>
              <TrophyIcon />
            </span>
          </span>
        ) : null}
      </div>
      {record ? (
        <span role="status" className="sr-only">
          {`Nouveau record : ${performance!.value} ${performance!.unit}${
            record.weightKg != null ? ` × ${record.reps}` : ''
          }, ${record.name}`}
        </span>
      ) : null}
      {best && performance ? (
        <>
          <div className="rcp-tv">
            {performance.value}
            <small> {performance.unit}</small>
          </div>
          <span className="rcp-tl">
            {[best.name, best.weightKg != null ? `${best.reps} rép.` : null, recordDelta]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {model.recordSteps.length > 1 ? <StepSparkline values={model.recordSteps} /> : null}
        </>
      ) : (
        <span className="rcp-tl" style={{ marginTop: 8 }}>
          Séance au poids du corps
        </span>
      )}
    </BentoTile>
  )
}

export function ZoneTimeTile({ model }: { model: RecapModel }) {
  if (!model.heart) {
    return null
  }
  const { zoneMinutes, zoneBounds } = model.heart
  const cells = zoneMinutes.flatMap((minutes, zone) =>
    Array.from({ length: minutes }, () => ({ color: ZONE_COLORS[zone] })),
  )
  const ranges = [
    `< ${zoneBounds[0]} bpm`,
    `${zoneBounds[0]}–${zoneBounds[1] - 1}`,
    `${zoneBounds[1]}–${zoneBounds[2] - 1}`,
    `${zoneBounds[2]}–${zoneBounds[3] - 1}`,
    `${zoneBounds[3]}+`,
  ]

  return (
    <BentoTile span={2} testId="recap-tile-zones">
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <Eyebrow color={RC.text}>Temps par zone</Eyebrow>
        <span className="rcp-tl">1 carré = 1 min</span>
      </div>
      <Waffle cells={cells} />
      <div className="rcp-zrows">
        {zoneMinutes.map((minutes, zone) => (
          <div key={zone}>
            <b style={{ color: ZONE_COLORS[zone] }}>{ZONE_NAMES[zone]}</b>
            <span>{ZONE_LABELS[zone]}</span>
            <span className="rcp-tl">{ranges[zone]}</span>
            <b>{minutes}′</b>
          </div>
        ))}
      </div>
    </BentoTile>
  )
}

export function WorkRestTile({ model }: { model: RecapModel }) {
  if (!model.timeline.hasTimestamps) {
    return null
  }
  const unit = model.isEmom ? 'rounds' : 'séries'
  return (
    <BentoTile span={2} testId="recap-tile-workrest">
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <Eyebrow color={RC.text}>Sous charge vs repos</Eyebrow>
        <span className="rcp-tl">1 carré = 30 s</span>
      </div>
      <Waffle cells={workRestWaffleCells(model)} dense />
      <div className="rcp-zrows">
        {model.workRest.perExercise.map((row, index) => (
          <div key={index}>
            <b style={{ color: RC.gold }}>▪</b>
            <span>{row.name}</span>
            <span className="rcp-tl">
              {row.sets} {row.sets > 1 ? unit : unit.replace(/s$/, '')}
            </span>
            <b>{formatMinSec(row.timeUnderLoadSeconds)}</b>
          </div>
        ))}
        {model.workRest.averageRestSeconds != null ? (
          <div style={{ borderTop: `1px solid ${RC.inset}`, paddingTop: 6 }}>
            <b />
            <span>Repos moyen</span>
            <span className="rcp-tl">entre séries</span>
            <b>{formatMinSec(model.workRest.averageRestSeconds)}</b>
          </div>
        ) : null}
      </div>
    </BentoTile>
  )
}

export function MusclesTile({ model }: { model: RecapModel }) {
  return (
    <BentoTile testId="recap-tile-muscles">
      <Eyebrow>Muscles</Eyebrow>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
        {model.muscles.map((muscle) => {
          const color = muscleColor(muscle.pct)
          return (
            <div className="rcp-mb" key={muscle.key}>
              <span>
                {muscle.label} <b style={{ color }}>{muscle.pct} %</b>
              </span>
              <div>
                <i style={{ width: `${muscle.pct}%`, background: color }} />
              </div>
            </div>
          )
        })}
      </div>
    </BentoTile>
  )
}

export function ProgressionTile({ model }: { model: RecapModel }) {
  const rows = model.progressions.slice(0, 4)
  return (
    <BentoTile testId="recap-tile-progression">
      <Eyebrow>Progression</Eyebrow>
      {rows.length > 0 ? (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 8 }}>
            {rows.map((row) => (
              <div className="rcp-row" key={row.key}>
                <span>{row.name}</span>
                <b style={{ color: row.changePct > 0 ? RC.green : RC.text2 }}>
                  {formatSignedPct(row.changePct)}
                </b>
              </div>
            ))}
          </div>
          <span className="rcp-tl" style={{ marginTop: 'auto' }}>
            vs la dernière fois
          </span>
        </>
      ) : (
        <span className="rcp-tl" style={{ marginTop: 8, fontSize: 13 }}>
          Première fois sur ces exercices
        </span>
      )}
    </BentoTile>
  )
}
