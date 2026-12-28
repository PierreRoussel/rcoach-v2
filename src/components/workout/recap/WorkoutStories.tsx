import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { forwardRef } from 'react'

import {
  formatClock,
  formatKg,
  formatPerformance,
  formatScore,
  formatSignedPct,
  formatTonnes,
  type RecapModel,
} from '@/lib/workout/recap-metrics'

import { RC, ZONE_COLORS, ZONE_NAMES } from './colors'
import { DotTimeline } from './DotTimeline'
import { workRestWaffleCells } from './recap-format'
import { SegmentRing } from './SegmentRing'
import { TrophyIcon, UpIcon } from './icons'
import { Waffle } from './Waffle'

function storyTimeline(model: RecapModel, width: number, height: number) {
  if (model.hasWear && model.heart) {
    return (
      <DotTimeline
        mode="heart"
        width={width}
        height={height}
        perMinute={model.heart.perMinute}
        maxBpm={model.heart.maxBpm}
        maxHeartRate={model.heart.maxHeartRate}
      />
    )
  }
  return (
    <DotTimeline
      mode="tonnage"
      width={width}
      height={height}
      points={model.tonnageMinutes}
      totalKg={model.tonnageKg}
    />
  )
}

function timelineCaption(model: RecapModel) {
  if (model.hasWear) return 'Ma séance au rythme du cœur'
  return model.setsCount > 0 ? 'Mon tonnage, minute après minute' : 'Ma séance du jour'
}

function shortDate(iso: string) {
  const label = format(new Date(iso), 'EEE d MMM', { locale: fr })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

// ---------------------------------------------------------------------------
// Story photo
// ---------------------------------------------------------------------------

type WorkoutStoryPhotoProps = {
  model: RecapModel
  /** Data URL de la photo (évite une image vide à l'export). */
  photoUrl?: string | null
  place?: string | null
}

export const WorkoutStoryPhoto = forwardRef<HTMLDivElement, WorkoutStoryPhotoProps>(
  function WorkoutStoryPhoto({ model, photoUrl, place }, ref) {
    const wear = model.hasWear && model.effort != null
    const stats: Array<[string, string]> = wear
      ? [
          [formatClock(model.durationSeconds), 'Durée'],
          ...(model.setsCount > 0
            ? [[formatTonnes(model.tonnageKg), 'Tonnage'] as [string, string]]
            : []),
          [String(model.heart?.avgBpm ?? '—'), 'bpm moy.'],
          [formatScore(model.effort!.score), 'Effort'],
        ]
      : model.setsCount === 0
        ? [[formatClock(model.durationSeconds), 'Durée']]
        : [
          [formatClock(model.durationSeconds), 'Durée'],
          [formatTonnes(model.tonnageKg), 'Tonnage'],
          model.isEmom
            ? [formatKg(model.kcal), 'kcal']
            : [String(model.setsCount), 'Séries'],
          [formatScore(model.load.score), 'Charge'],
        ]
    const eyebrow = [shortDate(model.startedAt), place?.trim()].filter(Boolean).join(' · ')

    return (
      <div ref={ref} className="rcp rcp-story rcp-story-photo" data-testid="story-photo">
        {photoUrl ? (
          <img className="rcp-photo" src={photoUrl} alt="" />
        ) : (
          <div className="rcp-photo-slot">Ta photo de séance</div>
        )}
        <div
          style={{
            position: 'absolute',
            top: 22,
            left: 20,
            right: 20,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <b style={{ letterSpacing: '.2em', fontSize: 13 }}>RCOACH</b>
          {model.records.length > 0 ? (
            <span className="rcp-chip" style={{ background: 'rgba(30,35,44,.7)', color: RC.gold }}>
              <TrophyIcon />
              {model.records.length} {model.records.length > 1 ? 'records' : 'record'}
            </span>
          ) : null}
        </div>
        <div
          style={{
            position: 'absolute',
            left: 12,
            right: 12,
            bottom: 12,
            background: 'rgba(30,35,44,.92)',
            borderRadius: 24,
            padding: '18px 18px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div>
            <span className="rcp-eb">{eyebrow}</span>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2 }}>{model.title}</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 6 }}>
            {stats.map(([value, label], index) => (
              <div key={label} style={{ display: 'flex', flexDirection: 'column' }}>
                <b
                  style={{
                    fontSize: 19,
                    fontWeight: 800,
                    color: index === stats.length - 1 && stats.length > 1 ? (wear ? RC.orange : RC.gold) : undefined,
                  }}
                >
                  {value}
                </b>
                <span style={{ fontSize: 11, color: RC.text3 }}>{label}</span>
              </div>
            ))}
          </div>
          {wear || model.setsCount > 0 ? storyTimeline(model, 300, 54) : null}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 11.5,
              color: RC.text3,
            }}
          >
            <span>{timelineCaption(model)}</span>
            <span>rcoach.fr</span>
          </div>
        </div>
      </div>
    )
  },
)

// ---------------------------------------------------------------------------
// Story data
// ---------------------------------------------------------------------------

const tileStyle = { minHeight: 0, padding: '12px 14px' } as const

export const WorkoutStoryData = forwardRef<HTMLDivElement, { model: RecapModel }>(
  function WorkoutStoryData({ model }, ref) {
    const wear = model.hasWear && model.effort != null && model.heart != null
    const color = wear ? RC.orange : RC.gold
    const score = wear ? model.effort!.score : model.load.score
    const record = model.bestRecord ?? model.bestSet
    const performance = record ? formatPerformance(record) : null
    // Une seule ligne (« Plus forte progression ») : à deux, la story 360×640
    // débordait et coupait le pied (séries · durée · rcoach.fr).
    const topProgressions = [...model.progressions]
      .filter((row) => row.changePct > 0)
      .sort((a, b) => b.changePct - a.changePct)
      .slice(0, 1)
    const minutes = Math.round(model.durationSeconds / 60)
    const footer = wear
      ? `${model.setsCount} séries · ${minutes} min · ${model.kcal} kcal`
      : model.isEmom
        ? `${minutes} min · ${model.kcal} kcal`
        : `${model.setsCount} séries · ${model.repsCount} rép. · ${minutes} min`

    let waffle: React.ReactNode
    if (wear) {
      const zones = model.heart!.zoneMinutes
      waffle = (
        <div className="rcp-tile" style={tileStyle}>
          <span className="rcp-eb" style={{ color: RC.text }}>
            {zones.reduce((a, b) => a + b, 0)} min par zone
          </span>
          <Waffle
            cells={zones.flatMap((count, zone) =>
              Array.from({ length: count }, () => ({ color: ZONE_COLORS[zone] })),
            )}
            style={{ margin: '8px 0 6px' }}
          />
          <div className="rcp-wl">
            {zones.map((count, zone) => (
              <span key={zone}>
                <b style={{ color: ZONE_COLORS[zone] }}>{ZONE_NAMES[zone]}</b> {count}′
              </span>
            ))}
          </div>
        </div>
      )
    } else if (model.timeline.hasTimestamps) {
      waffle = (
        <div className="rcp-tile" style={tileStyle}>
          <span className="rcp-eb" style={{ color: RC.text }}>
            Sous charge vs repos
          </span>
          <Waffle cells={workRestWaffleCells(model)} dense style={{ margin: '8px 0 6px' }} />
          <div className="rcp-wl">
            <span>
              <b style={{ color: RC.gold }}>{Math.round(model.workRest.timeUnderLoadSeconds / 60)}′</b>{' '}
              sous charge
            </span>
            <span>
              <b>{Math.round(model.workRest.restSeconds / 60)}′</b> repos
            </span>
          </div>
        </div>
      )
    } else {
      waffle = null
    }

    return (
      <div ref={ref} className="rcp rcp-story rcp-story-data" data-testid="story-data">
        <div className="rcp-s-top">
          <b>RCOACH</b>
          <span>{format(new Date(model.startedAt), 'd MMM yyyy', { locale: fr })}</span>
        </div>
        <div>
          <span className="rcp-eb">{model.title}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div className="rcp-tile" style={{ minHeight: 0, alignItems: 'center', padding: 12 }}>
            <div className="rcp-ringwrap" style={{ width: 128, height: 128, margin: 0 }}>
              <SegmentRing value={score} color={color} size={128} strokeWidth={12} />
              <div className="rcp-ringv">
                <span className="rcp-eb" style={{ color, fontSize: 10 }}>
                  {wear ? 'Effort' : 'Charge'}
                </span>
                <b style={{ fontSize: 30 }}>{formatScore(score)}</b>
                <span>sur 21</span>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="rcp-tile" style={{ ...tileStyle, flex: 1 }}>
              <span className="rcp-eb">Tonnage</span>
              <div className="rcp-tv" style={{ fontSize: 28 }}>
                {formatKg(model.tonnageKg)}
                <small> kg</small>
              </div>
              {model.tonnageChange && model.tonnageChange.pct > 0 ? (
                <span className="rcp-pill" style={{ marginTop: 4, alignSelf: 'flex-start' }}>
                  <UpIcon />
                  {formatSignedPct(model.tonnageChange.pct)}
                </span>
              ) : null}
            </div>
            <div className="rcp-tile" style={{ ...tileStyle, flex: 1 }}>
              <span className="rcp-eb" style={{ color: wear ? RC.pink : RC.gold }}>
                {wear ? 'FC max' : model.bestRecord ? 'Record' : 'Meilleure série'}
              </span>
              <div className="rcp-tv" style={{ fontSize: 28 }}>
                {wear ? model.heart!.maxBpm : (performance?.value ?? '—')}
                <small> {wear ? 'bpm' : performance?.unit}</small>
              </div>
              <span className="rcp-tl">
                {wear
                  ? `${model.heart!.avgBpm} bpm de moyenne`
                  : record
                    ? [record.name, record.weightKg != null ? `${record.reps} rép.` : null]
                        .filter(Boolean)
                        .join(' · ')
                    : ''}
              </span>
            </div>
          </div>
        </div>
        <div className="rcp-tile" style={tileStyle}>
          <span className="rcp-eb" style={{ color: RC.text }}>
            {timelineCaption(model)}
          </span>
          <div style={{ marginTop: 8 }}>{storyTimeline(model, 296, 40)}</div>
        </div>
        {waffle}
        {topProgressions.length > 0 ? (
          <div
            className="rcp-tile"
            // Seul bloc compressible : le pied de story reste toujours visible.
            style={{ ...tileStyle, gap: 5, flexShrink: 1, overflow: 'hidden' }}
          >
            <span className="rcp-eb">Plus forte progression</span>
            {topProgressions.map((row) => (
              <div className="rcp-row" key={row.key}>
                <span>{row.name}</span>
                <b style={{ color: RC.green }}>{formatSignedPct(row.changePct)}</b>
              </div>
            ))}
          </div>
        ) : null}
        <div className="rcp-s-ft" style={{ marginTop: 'auto' }}>
          <span>{footer}</span>
          <span>rcoach.fr</span>
        </div>
      </div>
    )
  },
)
