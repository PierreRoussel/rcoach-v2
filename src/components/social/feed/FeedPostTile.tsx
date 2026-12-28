import { RC } from '@/components/workout/recap/colors'
import { TrophyIcon } from '@/components/workout/recap/icons'
import { SegmentRing } from '@/components/workout/recap/SegmentRing'
import { buildFeedCurve } from '@/lib/social/feed-curve'
import type { FeedPostFormat, FeedPostSnapshot } from '@/lib/social/feed-post'
import {
  formatKg,
  formatMinutesPrime,
  formatPerformance,
  formatScore,
  formatTonnes,
} from '@/lib/workout/recap-metrics'

type FeedPostTileProps = {
  snapshot: FeedPostSnapshot
  format: FeedPostFormat
  photoUrl?: string | null
}

const CURVE_WIDTH = 300
const CURVE_HEIGHT = 60

function FeedStats({ snapshot }: { snapshot: FeedPostSnapshot }) {
  const items: Array<[string, string]> = [
    [formatMinutesPrime(snapshot.durationSeconds), 'Durée'],
    [formatTonnes(snapshot.tonnageKg), 'Tonnage'],
    [String(snapshot.setsCount), 'Séries'],
  ]
  if (snapshot.avgBpm != null) {
    items.push([`${Math.round(snapshot.avgBpm)}`, 'bpm moy.'])
  }

  return (
    <div className="rcp-feed-stats">
      {items.map(([value, label]) => (
        <div key={label}>
          <b>{value}</b>
          <span>{label}</span>
        </div>
      ))}
    </div>
  )
}

function FeedChips({ snapshot }: { snapshot: FeedPostSnapshot }) {
  const { bestRecord, unloadedRecord } = snapshot
  const unloaded = unloadedRecord ? formatPerformance({ ...unloadedRecord, weightKg: null }) : null
  const record = bestRecord
    ? `${bestRecord.name} · ${formatKg(bestRecord.weightKg)} kg × ${bestRecord.reps}`
    : unloadedRecord && unloaded
      ? `${unloadedRecord.name} · ${unloaded.value} ${unloaded.unit}`.trim()
      : null
  if (!record && snapshot.muscles.length === 0) {
    return null
  }

  return (
    <div className="rcp-feed-chips">
      {record ? (
        <span className="rcp-feed-chip" data-tone="gold" data-testid="feed-post-record">
          <TrophyIcon />
          {record}
        </span>
      ) : null}
      {snapshot.muscles.map((muscle) => (
        <span key={muscle.label} className="rcp-feed-chip">
          {muscle.label}
        </span>
      ))}
    </div>
  )
}

/** Tonnage cumulé au fil de la séance (ligne + aire), légendé — même lecture que les stories. */
function FeedCurve({ snapshot }: { snapshot: FeedPostSnapshot }) {
  const curve = buildFeedCurve(snapshot.timeline, CURVE_WIDTH, CURVE_HEIGHT)
  if (!curve) {
    return null
  }

  return (
    <div className="rcp-feed-curve" data-testid="feed-post-curve">
      <div className="rcp-feed-curve-legend">
        <span>Tonnage cumulé</span>
        <b>{formatTonnes(snapshot.tonnageKg)}</b>
      </div>
      <svg
        viewBox={`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}`}
        role="img"
        aria-label={`Tonnage cumulé au fil de la séance : ${formatTonnes(snapshot.tonnageKg)}`}
      >
        <path className="rcp-feed-curve-area" d={curve.areaPath} />
        <path className="rcp-feed-curve-line" d={curve.linePath} />
        {curve.markers.map((marker) => (
          <circle
            key={`${marker.x}-${marker.y}`}
            className="rcp-feed-curve-dot"
            data-record={marker.isRecord}
            cx={marker.x}
            cy={marker.y}
            r={marker.isRecord ? 4 : 3.5}
          />
        ))}
      </svg>
    </div>
  )
}

/** Tuile d'une séance publiée : photo plein cadre ou jauges, toujours sur fond Obsidienne. */
export function FeedPostTile({ snapshot, format, photoUrl }: FeedPostTileProps) {
  if (format === 'photo') {
    return (
      <div className="rcp rcp-feed rcp-feed-photo" data-testid="feed-post-tile" data-format="photo">
        {photoUrl ? (
          <img src={photoUrl} alt={`Séance ${snapshot.title}`} loading="lazy" decoding="async" />
        ) : (
          <div className="rcp-feed-photo-empty">Ajoutez une photo</div>
        )}
        <div className="rcp-feed-photo-info">
          <div>
            <p className="rcp-feed-title">{snapshot.title}</p>
            <FeedStats snapshot={snapshot} />
          </div>
          <FeedChips snapshot={snapshot} />
        </div>
      </div>
    )
  }

  return (
    <div className="rcp rcp-feed rcp-feed-gauges" data-testid="feed-post-tile" data-format="gauges">
      <div className="rcp-feed-top">
        <div className="rcp-feed-ring">
          <SegmentRing value={snapshot.loadScore} color={RC.gold} size={92} strokeWidth={8} />
          <div className="rcp-feed-ring-val">
            <b>{formatScore(snapshot.loadScore)}</b>
            <span>Charge</span>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="rcp-feed-title">{snapshot.title}</p>
          <FeedStats snapshot={snapshot} />
        </div>
      </div>
      <FeedCurve snapshot={snapshot} />
      <FeedChips snapshot={snapshot} />
    </div>
  )
}
