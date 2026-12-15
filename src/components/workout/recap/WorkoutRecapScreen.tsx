import { useState } from 'react'

import { WorkoutRecordsDrawer } from '@/components/workout/WorkoutRecordsDrawer'
import type { PersonalRecordHit } from '@/lib/stats/workout-metrics'
import {
  formatMinutesPrime,
  formatScore,
  formatSignedScore,
  formatTonnes,
  levelLabel,
  type RecapModel,
} from '@/lib/workout/recap-metrics'

import { RC } from './colors'
import { recapDateLabel, recordsHeadline } from './recap-format'
import { CloseIcon, DumbbellIcon, ShareIcon, WatchIcon } from './icons'
import {
  BentoGrid,
  DensityTile,
  HeartTile,
  LoadTile,
  MusclesTile,
  ProgressionTile,
  RecordTile,
  TonnageTile,
  WorkRestTile,
  ZoneTimeTile,
} from './RecapTiles'
import { SegmentRing } from './SegmentRing'

export function RecapTopBar({
  model,
  onClose,
  onShare,
}: {
  model: RecapModel
  onClose: () => void
  onShare: () => void
}) {
  return (
    <div className="rcp-topb">
      <button type="button" className="rcp-rb" aria-label="Fermer" onClick={onClose}>
        <CloseIcon />
      </button>
      <div className="rcp-topb-title">
        <div className="rcp-eb">{recapDateLabel(model.startedAt)}</div>
        <div className="rcp-topb-name">{model.title}</div>
      </div>
      <button type="button" className="rcp-rb" aria-label="Partager" onClick={onShare}>
        <ShareIcon />
      </button>
    </div>
  )
}

export function RecapHeroRing({
  model,
  sourceLabel,
  onOpenRecords,
}: {
  model: RecapModel
  sourceLabel: string
  onOpenRecords: () => void
}) {
  const wear = model.hasWear && model.effort != null
  const score = wear ? model.effort!.score : model.load.score
  const delta = wear ? model.effort!.deltaVsAverage : model.load.deltaVsAverage
  const color = wear ? RC.orange : RC.gold
  const headline = recordsHeadline(model.records.length)
  const comparison =
    delta != null ? `${formatSignedScore(delta)} vs ta moyenne sur 4 semaines` : null
  const caption = wear
    ? comparison
    : ['Volume × intensité', comparison].filter(Boolean).join(' · ')

  return (
    <div className="rcp-hero">
      <div className="rcp-ringwrap" style={{ width: 210, height: 210 }}>
        <SegmentRing value={score} color={color} size={210} strokeWidth={16} />
        <div className="rcp-ringv">
          <span className="rcp-eb" style={{ color }}>
            {wear ? 'Effort' : 'Charge'}
          </span>
          <b style={{ fontSize: 58, letterSpacing: '-.03em' }} data-testid="recap-hero-score">
            {formatScore(score)}
          </b>
          <span>sur 21</span>
        </div>
      </div>
      {headline ? (
        <button
          type="button"
          className="rcp-hero-level rcp-hero-level-btn"
          onClick={onOpenRecords}
          data-testid="recap-headline"
        >
          {headline}
        </button>
      ) : (
        <div className="rcp-hero-level" data-testid="recap-headline">
          {levelLabel(wear ? 'effort' : 'load', score)}
        </div>
      )}
      {caption ? (
        <div className="rcp-tl" style={{ fontSize: 13 }} data-testid="recap-hero-caption">
          {caption}
        </div>
      ) : null}
      <span className="rcp-chip" data-testid="recap-source">
        {model.hasWear ? <WatchIcon /> : <DumbbellIcon />}
        {model.hasWear ? sourceLabel : 'Sans montre'}
      </span>
    </div>
  )
}

export function RecapStatStrip({ model }: { model: RecapModel }) {
  const items: Array<[string, string]> = [
    [formatMinutesPrime(model.durationSeconds), 'durée'],
    [formatTonnes(model.tonnageKg), 'tonnage'],
  ]
  if (!model.isEmom) {
    items.push([String(model.setsCount), 'séries'])
    items.push([String(model.repsCount), model.hasWear ? 'rép.' : 'répétitions'])
  }
  const avg = model.heart?.avgBpm ?? model.heartSummary?.avgBpm
  if (avg != null) {
    items.push([String(avg), 'bpm moy.'])
  }
  if (!model.hasWear && model.heartSummary) {
    items.push([String(model.heartSummary.maxBpm), 'bpm max'])
  }

  return (
    <div
      className="rcp-strip"
      style={{ gridTemplateColumns: `repeat(${items.length},1fr)` }}
      data-testid="recap-strip"
    >
      {items.map(([value, label]) => (
        <div key={label}>
          <b>{value}</b>
          <span>{label}</span>
        </div>
      ))}
    </div>
  )
}

type WorkoutRecapScreenProps = {
  open: boolean
  model: RecapModel | null
  records: PersonalRecordHit[]
  sourceLabel?: string
  onClose: () => void
  onShare: () => void
  /** Absent → bouton « Voir le détail des séries » masqué (ex. déjà sur la page détail). */
  onViewDetails?: () => void
}

/** Écran plein « Récap Bento » (remplace l'ancienne modale WorkoutRecapDialog). */
export function WorkoutRecapScreen({
  open,
  model,
  records,
  sourceLabel = 'Montre connectée',
  onClose,
  onShare,
  onViewDetails,
}: WorkoutRecapScreenProps) {
  const [recordsOpen, setRecordsOpen] = useState(false)

  if (!open || !model) {
    return null
  }

  const wear = model.hasWear

  return (
    <div
      className="rcp rcp-screen"
      role="dialog"
      aria-modal="true"
      aria-label="Récap de séance"
      data-testid="workout-recap-screen"
      data-wear={wear ? 'true' : 'false'}
    >
      <div className="rcp-ph">
        <RecapTopBar model={model} onClose={onClose} onShare={onShare} />
        <RecapHeroRing
          model={model}
          sourceLabel={sourceLabel}
          onOpenRecords={() => setRecordsOpen(true)}
        />
        <RecapStatStrip model={model} />
        <BentoGrid>
          <TonnageTile model={model} />
          <DensityTile model={model} />
          {wear ? <HeartTile model={model} /> : null}
          {wear ? <LoadTile model={model} /> : null}
          <RecordTile model={model} onOpenRecords={() => setRecordsOpen(true)} />
          {wear ? <ZoneTimeTile model={model} /> : null}
          <WorkRestTile model={model} />
          <MusclesTile model={model} />
          <ProgressionTile model={model} />
        </BentoGrid>
        <button type="button" className="rcp-cta" onClick={onShare}>
          Partager ma séance
        </button>
        {onViewDetails ? (
          <button type="button" className="rcp-cta2" onClick={onViewDetails}>
            Voir le détail des séries
          </button>
        ) : null}
      </div>
      <WorkoutRecordsDrawer
        open={recordsOpen}
        onOpenChange={setRecordsOpen}
        records={records}
        workoutTitle={model.title}
      />
    </div>
  )
}
