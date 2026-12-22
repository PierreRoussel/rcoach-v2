import { forwardRef } from 'react'

import { RC } from '@/components/workout/recap/colors'
import { STRENGTH_LEVELS } from '@/lib/strength/strength-level'
import type { StrengthStoryModel, StrengthStoryTile } from '@/lib/strength/strength-story'

function StoryTile({ tile, large = false }: { tile: StrengthStoryTile; large?: boolean }) {
  return (
    <div
      className="rcp-tile"
      data-testid={`strength-story-${tile.table}`}
      style={{ minHeight: 0, padding: large ? '28px 20px' : '11px 16px', gap: large ? 12 : 5 }}
    >
      <span className="rcp-eb">{tile.name}</span>
      <b style={{ fontSize: large ? 44 : 24, fontWeight: 800, lineHeight: 1.1 }}>{tile.level}</b>
      <div style={{ display: 'flex', gap: 4 }} aria-hidden>
        {STRENGTH_LEVELS.map((level, index) => (
          <i
            key={level.id}
            style={{
              flex: 1,
              height: large ? 10 : 7,
              borderRadius: 4,
              background: index < tile.filledSegments ? RC.gold : RC.inset,
            }}
          />
        ))}
      </div>
      {tile.detail ? (
        <span style={{ fontSize: large ? 18 : 14, fontWeight: 600, color: RC.text2 }}>
          {tile.detail}
        </span>
      ) : null}
    </div>
  )
}

/** Story « niveau de force » (360 × 640) : affiche uniquement `StrengthStoryModel`. */
export const StrengthStory = forwardRef<HTMLDivElement, { model: StrengthStoryModel }>(
  function StrengthStory({ model }, ref) {
    const single = model.lifts.length === 1
    return (
      <div
        ref={ref}
        className="rcp rcp-story rcp-story-data"
        style={{ padding: '22px 18px 18px', gap: 10 }}
        data-testid="strength-story"
      >
        <div className="rcp-s-top">
          <b>RCOACH</b>
          <span>{model.month}</span>
        </div>
        <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.1, margin: '10px 0 6px' }}>
          Mon niveau de force
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            flex: 1,
            justifyContent: single ? 'center' : 'flex-start',
          }}
        >
          {model.lifts.map((tile) => (
            <StoryTile key={tile.table} tile={tile} large={single} />
          ))}
          {model.total ? <StoryTile tile={model.total} /> : null}
        </div>
        <div className="rcp-s-ft" style={{ gap: 12 }}>
          <span>Repères : compétiteurs, à poids et sexe équivalents</span>
          <span>rcoach.fr</span>
        </div>
      </div>
    )
  },
)
