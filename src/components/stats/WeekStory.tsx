import { forwardRef } from 'react'

import { RC } from '@/components/workout/recap/colors'
import { TrophyIcon, UpIcon } from '@/components/workout/recap/icons'
import type { WeekStoryModel } from '@/lib/stats/week-story'

const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const oneLine = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const
const tile = { minHeight: 0, padding: '14px 16px' } as const

/** Story « Ma semaine » (360 × 640) : n'affiche que `WeekStoryModel`. */
export const WeekStory = forwardRef<HTMLDivElement, { model: WeekStoryModel }>(function WeekStory({ model }, ref) {
  // Semaine sans record : chiffres agrandis et centrés, sinon l'image paraît vide.
  const sparse = model.records == null
  return (
    <div ref={ref} className="rcp rcp-story rcp-story-data" style={{ padding: '22px 18px 18px', gap: 10 }} data-testid="week-story">
      <div className="rcp-s-top">
        <b>RCOACH</b>
        <span>{model.range}</span>
      </div>
      <div style={{ margin: sparse ? 'auto 0 10px' : '10px 0 4px' }}>
        <span className="rcp-eb">{model.eyebrow}</span>
        <div style={{ fontSize: sparse ? 54 : 34, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.02em' }}>{model.headline}</div>
      </div>
      <div className="rcp-tile" style={{ ...tile, flexDirection: 'row', justifyContent: 'space-between' }}>
        {DAYS.map((day, index) => (
          <div key={index} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <i
              style={{
                display: 'grid', placeItems: 'center', width: 32, height: 32, borderRadius: 16, fontStyle: 'normal',
                fontSize: 14, fontWeight: 800, color: RC.bg, background: model.days[index] ? RC.gold : RC.inset,
              }}
            >
              {model.days[index]! > 1 ? model.days[index] : null}
            </i>
            <span style={{ fontSize: 12, color: RC.text3 }}>{day}</span>
          </div>
        ))}
      </div>
      {model.stats.length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${model.stats.length}, minmax(0, 1fr))`, gap: 10 }}>
          {model.stats.map((stat) => (
            <div key={stat.label} className="rcp-tile" style={tile}>
              <span className="rcp-eb">{stat.label}</span>
              <div className="rcp-tv" style={{ fontSize: sparse ? 34 : 30, whiteSpace: 'nowrap' }}>{stat.value}</div>
              {stat.change ? (
                <span className="rcp-pill" style={{ marginTop: 4, alignSelf: 'flex-start' }}><UpIcon />{stat.change}</span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {model.records ? (
        <div className="rcp-tile" style={{ ...tile, gap: 8 }}>
          <span className="rcp-eb" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><TrophyIcon />{model.records.title}</span>
          {model.records.rows.map((row) => (
            <div key={row.name + row.value} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 15 }}>
              <span style={{ ...oneLine, color: RC.text2 }}>{row.name}</span>
              <b style={{ whiteSpace: 'nowrap', flex: 'none' }}>{row.value}</b>
            </div>
          ))}
        </div>
      ) : null}
      {model.muscles && !model.food ? (
        <div className="rcp-tile" style={tile}>
          <span className="rcp-eb">Muscles les plus travaillés</span>
          <b style={{ ...oneLine, fontSize: 15 }}>{model.muscles}</b>
        </div>
      ) : null}
      {model.food ? (
        <div className="rcp-tile" style={tile}>
          <span className="rcp-eb" style={{ color: RC.green }}>Côté assiette</span>
          <b style={{ ...oneLine, fontSize: 15 }}>{model.food}</b>
        </div>
      ) : null}
      <div className="rcp-s-ft" style={{ marginTop: 'auto' }}>
        <span>Ma semaine sur RCoach</span>
        <span>rcoach.fr</span>
      </div>
    </div>
  )
})
