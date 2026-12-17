import { RC } from '@/components/workout/recap/colors'
import { TrophyIcon } from '@/components/workout/recap/icons'
import { SegmentRing } from '@/components/workout/recap/SegmentRing'
import type { FeedPostFormat, FeedPostSnapshot } from '@/lib/social/feed-post'
import {
  formatKg,
  formatMinutesPrime,
  formatScore,
  formatTonnes,
} from '@/lib/workout/recap-metrics'

type FeedPostTileProps = {
  snapshot: FeedPostSnapshot
  format: FeedPostFormat
  photoUrl?: string | null
}

const CURVE_WIDTH = 300
const CURVE_HEIGHT = 44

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
  const record = snapshot.bestRecord
  if (!record && snapshot.muscles.length === 0) {
    return null
  }

  return (
    <div className="rcp-feed-chips">
      {record ? (
        <span className="rcp-feed-chip" data-tone="gold" data-testid="feed-post-record">
          <TrophyIcon />
          {record.name} · {formatKg(record.weightKg)} kg × {record.reps}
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

/** Courbe de tonnage cumulé, un point par tranche — même lecture que les stories. */
function FeedCurve({ snapshot }: { snapshot: FeedPostSnapshot }) {
  const points = snapshot.timeline
  if (points.length < 2) {
    return null
  }
  const total = Math.max(1, points[points.length - 1].cumulative)
  const pitch = (CURVE_WIDTH - 6) / (points.length - 1)

  return (
    <div className="rcp-feed-curve">
      <svg viewBox={`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}`} aria-hidden>
        {points.map((point, index) => (
          <circle
            key={index}
            className="rcp-feed-curve-dot"
            data-record={point.isRecord}
            cx={(3 + index * pitch).toFixed(1)}
            cy={(CURVE_HEIGHT - 3 - (point.cumulative / total) * (CURVE_HEIGHT - 6)).toFixed(1)}
            r={3}
            opacity={point.hasWork ? 1 : 0.5}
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
          <img src={photoUrl} alt={`Photo de la séance ${snapshot.title}`} loading="lazy" />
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
