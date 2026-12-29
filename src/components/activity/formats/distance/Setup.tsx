import { Minus, Plus } from 'lucide-react'
import { lazy, Suspense } from 'react'

import { PlanBars } from '@/components/activity/formats/distance/bars'
import type { SetupProps } from '@/components/activity/formats/contract'
import { formatDistance, formatLength, formatRate, rateUnit, secondsAtTarget } from '@/components/activity/formats/distance/logic'
import { buildPlan } from '@/components/activity/formats/distance/plan'
import { distanceProfile } from '@/components/activity/formats/distance/profile'
import { type DistanceSetup, LIMITS, presetSetup, readSetup } from '@/components/activity/formats/distance/setup'
import { Button } from '@/components/ui/button'
import { formatActivityDuration, formatClock } from '@/lib/activity/format'
import { isGpsSport } from '@/lib/activity/gps/sports'
import { cn } from '@/lib/utils'

/** Android seulement : le site n'embarque rien du GPS. */
const GpsChoice =
  import.meta.env.MODE === 'android' ? lazy(() => import('@/components/activity/formats/distance/GpsChoice')) : null

const MODES = [
  { value: 'free', label: 'Libre' },
  { value: 'goal', label: 'Objectif' },
  { value: 'intervals', label: 'Fractionné' },
] as const

function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: ReadonlyArray<{ value: T; label: string }>
  value: T | null
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-h-11 rounded-[22px] px-4 text-sm font-semibold outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
            option.value === value ? 'bg-(--sport) text-bg' : 'bg-surface2',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function StepperRow({
  label,
  text,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string
  text: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
}) {
  return (
    <div className="flex min-h-13 items-center justify-between gap-2">
      <span className="min-w-0 text-base">{label}</span>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="soft"
          size="icon"
          className="bg-surface2"
          aria-label={`${label}, moins`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - step))}
        >
          <Minus className="size-5" />
        </Button>
        <output className="min-w-[76px] text-center text-base font-bold">{text}</output>
        <Button
          type="button"
          variant="soft"
          size="icon"
          className="bg-surface2"
          aria-label={`${label}, plus`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + step))}
        >
          <Plus className="size-5" />
        </Button>
      </div>
    </div>
  )
}

const secondsStep = (seconds: number) => (seconds < 60 ? 10 : seconds < 300 ? 30 : 60)
const clockOrNone = (seconds: number) => (seconds === 0 ? 'Aucun' : formatClock(seconds))

/** « Préparer » : libre, objectif ou fractionné. */
export default function Setup({ sportKey, setup: raw, onChange }: SetupProps) {
  const profile = distanceProfile(sportKey)
  const setup = readSetup(raw, sportKey)
  const change = (next: Partial<DistanceSetup>) => onChange(next)
  const { target } = profile
  const byDistance = setup.workKind === 'distance'

  const limited = (key: keyof typeof LIMITS) => ({
    value: setup[key],
    min: LIMITS[key][0],
    max: LIMITS[key][1],
    onChange: (value: number) => change({ [key]: value }),
  })

  const targetRow = (
    <StepperRow
      label="Rythme visé"
      text={setup.target > 0 ? `${formatRate(setup.target, profile)} ${rateUnit(profile)}` : 'Aucun'}
      value={setup.target}
      min={0}
      max={target.max}
      step={target.step}
      onChange={(value) =>
        change({ target: value < setup.target && value < target.min ? 0 : setup.target === 0 ? target.start : value })
      }
    />
  )

  return (
    <>
      {GpsChoice && isGpsSport(sportKey) ? (
        <Suspense fallback={null}>
          <GpsChoice setup={setup} onChange={(gps) => change({ gps })} />
        </Suspense>
      ) : null}
      <div role="group" aria-label="Type de séance" className="grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1">
        {MODES.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={setup.mode === value}
            onClick={() => change({ mode: value })}
            className={cn(
              'min-h-11 rounded-xl text-sm outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
              setup.mode === value ? 'bg-surface2 font-bold' : 'font-semibold text-text2',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {setup.mode === 'goal' ? (
        <section className="space-y-2 rounded-[20px] bg-surface p-5" aria-label="Objectif">
          <Choices
            label="Objectif en"
            options={[
              { value: 'distance', label: 'Distance' },
              { value: 'duration', label: 'Durée' },
            ]}
            value={setup.goalKind}
            onChange={(goalKind) => change({ goalKind })}
          />
          {setup.goalKind === 'distance' ? (
            <>
              <StepperRow label="Distance" text={formatDistance(setup.goalM, profile)} step={profile.goalStep} {...limited('goalM')} />
              {targetRow}
              {setup.target > 0 ? (
                <p className="text-sm text-text2">
                  Durée prévue : {formatClock(Math.round(secondsAtTarget(setup.goalM, setup.target, profile)))}
                </p>
              ) : null}
            </>
          ) : (
            <StepperRow label="Durée" text={formatActivityDuration(setup.goalS)} step={300} {...limited('goalS')} />
          )}
        </section>
      ) : null}

      {setup.mode === 'intervals' ? (
        <>
          <section className="space-y-3 rounded-[20px] bg-surface p-5" aria-label="Séance prévue">
            <Choices
              label="Raccourcis"
              options={profile.presets.map(({ label }, index) => ({ value: index, label }))}
              value={profile.presets.findIndex((preset) =>
                Object.entries(presetSetup(preset)).every(([key, value]) => setup[key as keyof DistanceSetup] === value),
              )}
              onChange={(index) => change(presetSetup(profile.presets[index]!))}
            />
            <PlanBars steps={buildPlan(setup)} done={0} className="w-full" />
            <p className="font-bold">
              {setup.reps} × {byDistance ? formatLength(setup.workM) : formatClock(setup.workS)}
              {setup.rest > 0 ? `, récup ${formatClock(setup.rest)}` : ', sans récup'}
            </p>
          </section>
          <section className="space-y-1 rounded-[20px] bg-surface px-4 py-3" aria-label="Réglages">
            <StepperRow label="Échauffement" text={clockOrNone(setup.warm)} step={60} {...limited('warm')} />
            <StepperRow label="Répétitions" text={String(setup.reps)} step={1} {...limited('reps')} />
            <div className="py-1">
              <Choices
                label="Partie rapide en"
                options={[
                  { value: 'time', label: 'En temps' },
                  { value: 'distance', label: 'En distance' },
                ]}
                value={setup.workKind}
                onChange={(workKind) => change({ workKind })}
              />
            </div>
            {byDistance ? (
              <StepperRow label="Vite" text={formatLength(setup.workM)} step={profile.workStep} {...limited('workM')} />
            ) : (
              <StepperRow label="Vite" text={formatClock(setup.workS)} step={secondsStep(setup.workS)} {...limited('workS')} />
            )}
            {targetRow}
            <StepperRow label="Récup" text={clockOrNone(setup.rest)} step={secondsStep(setup.rest)} {...limited('rest')} />
            <StepperRow label="Retour au calme" text={clockOrNone(setup.cool)} step={60} {...limited('cool')} />
          </section>
        </>
      ) : setup.gps ? null : (
        <section className="space-y-3 rounded-[20px] bg-surface p-5">
          <h2 className="text-base font-bold">Un tour mesure</h2>
          <Choices
            label="Un tour mesure"
            options={[
              ...profile.laps.map((meters) => ({ value: meters, label: formatLength(meters) })),
              { value: 0, label: 'Je ne sais pas' },
            ]}
            value={setup.lapM}
            onChange={(lapM) => change({ lapM })}
          />
          <p className="text-sm text-text2">
            {setup.lapM > 0
              ? `Touche « Tour » à chaque passage : la distance se calcule seule.`
              : 'Tu pourras noter la distance à la fin.'}
          </p>
        </section>
      )}
    </>
  )
}
