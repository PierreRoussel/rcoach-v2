import { useState } from 'react'

import { Flower } from '@/components/activity/formats/class/Flower'
import {
  classInfo,
  classStyles,
  draftMoments,
  fieldsInfo,
  fillFromLast,
  levelWord,
  MAX_LEVEL,
  MOMENT_LABEL_LIMIT,
  momentLabels,
  styleHasSprings,
  TEXT_LIMITS,
  type TextKey,
  ZONES,
} from '@/components/activity/formats/class/logic'
import type { FieldsProps } from '@/components/activity/formats/contract'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { usePreviousActivities } from '@/hooks/useActivities'
import { formatClock } from '@/lib/activity/format'
import { findSport } from '@/lib/activity/sports'
import type { WorkoutActivity } from '@/lib/activity/types'
import { cn } from '@/lib/utils'

const FOCUS = 'outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus'
const LEVELS = Array.from({ length: MAX_LEVEL }, (_, index) => index + 1)
const TEXT_LABELS: Record<TextKey, string> = { teacher: 'Prof', place: 'Lieu', springs: 'Ressorts', note: 'Note' }

/** Dernier cours de ce sport ; rien hors ligne ou au premier cours. */
function useLastClass(sportKey: string): WorkoutActivity | undefined {
  const [now] = useState(() => new Date().toISOString())
  // La requête ne lit que le sport et son nom.
  const { data } = usePreviousActivities({ sport_key: sportKey, sport_label: findSport(sportKey).label } as WorkoutActivity, now)
  return data?.[0]
}

/** Tout est facultatif : style, zones, noms des moments, puis les détails repliés. */
export function ClassFields({ fields, onChange, sportKey, draft }: FieldsProps) {
  const info = fieldsInfo(fields)
  const last = useLastClass(sportKey)
  const [opened, setOpened] = useState(false)
  const styles = classStyles(sportKey)
  const moments = draftMoments(draft)
  const labels = momentLabels(fields)
  const raw = (key: string) => (typeof fields[key] === 'string' ? fields[key] : '')
  const showDetails = opened || Boolean(info.teacher || info.place || info.springs || info.note)
  const lastInfo = last && classInfo(last)
  const canRepeat = Boolean(lastInfo?.style || lastInfo?.teacher || lastInfo?.place)
  const textKeys: TextKey[] = ['teacher', 'place', ...(styleHasSprings(sportKey, info.style) ? (['springs'] as const) : []), 'note']

  return (
    <div className="space-y-6">
      {last && canRepeat ? (
        <Button type="button" variant="soft" className="w-full" onClick={() => onChange(fillFromLast(fields, last))}>
          Comme la dernière fois
        </Button>
      ) : null}

      {styles.length > 0 ? (
        <div role="group" aria-labelledby="class-style">
          <h2 id="class-style" className="text-base font-bold">
            Style <span className="text-sm font-normal text-text2">(facultatif)</span>
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {styles.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={info.style === key}
                onClick={() => onChange({ style: info.style === key ? '' : key })}
                className={cn(
                  'min-h-11 rounded-[22px] px-4 text-sm font-semibold',
                  FOCUS,
                  info.style === key ? 'bg-(--sport) text-bg' : 'bg-surface2 text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div role="group" aria-labelledby="class-zones">
        <h2 id="class-zones" className="text-base font-bold">
          Qu’est-ce qui a travaillé ?
        </h2>
        <p className="mt-1 text-sm text-text2">Touche plusieurs fois pour monter d’un cran.</p>
        {Object.keys(info.zones).length > 0 ? (
          <div className="mx-auto mt-3 size-[150px]">
            <Flower zones={info.zones} seconds={0} />
          </div>
        ) : null}
        <div className="mt-3 grid grid-cols-3 gap-2">
          {ZONES.map(({ key, label }) => {
            const level = info.zones[key] ?? 0
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ zones: { ...info.zones, [key]: (level + 1) % (MAX_LEVEL + 1) } })}
                className={cn(
                  'flex min-h-[72px] flex-col items-center justify-center rounded-xl px-1 text-sm',
                  FOCUS,
                  level ? 'bg-(--sport) text-bg' : 'bg-surface2 text-foreground',
                )}
              >
                <span className="font-semibold">{label}</span> <span className="text-[13px]">{levelWord(level)}</span>
                <span className="mt-1.5 flex gap-1" aria-hidden>
                  {LEVELS.map((step) => (
                    <span key={step} className={cn('h-1 w-3 rounded-full bg-current', step > level && 'opacity-25')} />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {moments.length > 0 ? (
        <div role="group" aria-labelledby="class-moments">
          <h2 id="class-moments" className="text-base font-bold">
            Tes moments
          </h2>
          <ul className="mt-3 space-y-2">
            {moments.map(({ key, t }) => (
              <li key={key} className="flex items-center gap-3">
                <span className="w-14 shrink-0 text-sm font-bold">{formatClock(t)}</span>
                <Input
                  aria-label={`Nom du moment à ${formatClock(t)}`}
                  placeholder="Donne-lui un nom"
                  autoComplete="off"
                  maxLength={MOMENT_LABEL_LIMIT}
                  value={typeof labels[key] === 'string' ? labels[key] : ''}
                  onChange={(event) => onChange({ labels: { ...labels, [key]: event.target.value } })}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {showDetails ? (
        <div className="space-y-4">
          {textKeys.map((key) => {
            const props = {
              id: `class-${key}`,
              maxLength: TEXT_LIMITS[key],
              value: raw(key),
              autoComplete: 'off',
            }
            return (
              <div key={key} className="space-y-2">
                <label htmlFor={props.id} className="block text-sm font-bold">
                  {TEXT_LABELS[key]}
                </label>
                {key === 'note' ? (
                  <Textarea
                    {...props}
                    className="max-h-40 min-h-24 rounded-2xl border-line-strong bg-surface px-4 py-3 md:text-base dark:bg-surface"
                    onChange={(event) => onChange({ note: event.target.value })}
                  />
                ) : (
                  <Input
                    {...props}
                    placeholder={key === 'springs' ? '2 rouges, 1 bleu' : undefined}
                    onChange={(event) => onChange({ [key]: event.target.value })}
                  />
                )}
              </div>
            )
          })}
        </div>
      ) : (
        <Button type="button" variant="soft" className="w-full" onClick={() => setOpened(true)}>
          Ajouter des détails
        </Button>
      )}
    </div>
  )
}
