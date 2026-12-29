import { forwardRef } from 'react'

import { TrackShape } from '@/components/activity/formats/distance/TrackShape'
import { RC } from '@/components/workout/recap/colors'
import type { TrackDrawing } from '@/lib/activity/gps/drawing'

export type TrackStoryMode = 'story' | 'photo' | 'sticker'
export type TrackStoryModel = {
  mode: TrackStoryMode
  sport: string
  photo: string | null
  /** Null : sortie trop courte pour montrer sa forme sans dévoiler le départ. */
  drawing: TrackDrawing | null
  width: number
  height: number
  stats: Array<{ label: string; value: string }>
}

const WHITE = '#fff'
/** Lisible sur n'importe quelle photo. */
const SHADOW = '0 1px 10px rgb(0 0 0 / 55%)'

function Content({ model, color, text }: { model: TrackStoryModel; color: string; text: string }) {
  const { drawing, width, height, stats, sport } = model
  return (
    <>
      <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.02em' }}>{sport}</div>
      {drawing ? <TrackShape drawing={drawing} width={width} height={height} color={color} stroke={6} /> : null}
      <div style={{ display: 'grid', gridTemplateColumns: drawing ? `repeat(${stats.length}, auto)` : '1fr', gap: drawing ? 12 : 22, justifyContent: 'space-between' }}>
        {stats.map(({ label, value }) => (
          <div key={label}>
            <div style={{ fontSize: drawing ? 26 : 60, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.02em', whiteSpace: 'nowrap' }}>{value}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: text, marginTop: 3 }}>{label}</div>
          </div>
        ))}
      </div>
    </>
  )
}

/** Ni lieu, ni date, ni heure : seulement le sport, la forme et trois chiffres. */
export const TrackStory = forwardRef<HTMLDivElement, { model: TrackStoryModel }>(function TrackStory({ model }, ref) {
  const { mode, photo } = model
  if (mode === 'sticker') {
    return (
      // Damier : montre que le fond est transparent. Il n'est pas dans l'image, seul le bloc du milieu l'est.
      <div
        className="flex h-[640px] w-[360px] items-center"
        style={{ background: 'repeating-conic-gradient(#4b5260 0 25%, #3b414d 0 50%) 0 0 / 28px 28px' }}
      >
        <div ref={ref} data-testid="track-story" style={{ width: 360, padding: 18, display: 'grid', gap: 18, color: WHITE, textShadow: SHADOW, fontVariantNumeric: 'tabular-nums' }}>
          <Content model={model} color={WHITE} text={WHITE} />
          <div style={{ fontSize: 13, fontWeight: 800 }}>RCOACH</div>
        </div>
      </div>
    )
  }
  const onPhoto = mode === 'photo' && photo !== null
  return (
    <div
      ref={ref}
      data-testid="track-story"
      className="rcp rcp-story rcp-story-data"
      style={{ position: 'relative', padding: '22px 18px 18px', gap: 18, ...(onPhoto ? { color: WHITE, textShadow: SHADOW } : {}) }}
    >
      {onPhoto ? (
        <>
          <img src={photo} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(rgb(0 0 0 / 35%), rgb(0 0 0 / 10%) 40%, rgb(0 0 0 / 60%))' }} />
        </>
      ) : null}
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 18, flex: 1 }}>
        <div className="rcp-s-top" style={onPhoto ? { color: WHITE } : undefined}>
          <b>RCOACH</b>
        </div>
        <div style={{ margin: 'auto 0', display: 'grid', gap: 22 }}>
          <Content model={model} color={onPhoto ? WHITE : RC.gold} text={onPhoto ? WHITE : RC.text2} />
        </div>
        <div className="rcp-s-ft" style={onPhoto ? { color: WHITE } : undefined}>
          <span>Mesuré avec RCoach</span>
          <span>rcoach.fr</span>
        </div>
      </div>
    </div>
  )
})
