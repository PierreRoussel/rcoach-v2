import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Check, Flag } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ChartFigure } from '@/design-system'
import { summarizeGoalPath, type GoalPath, type GoalPathPoint } from '@/lib/goals/goal-path'
import { formatWeightKg } from '@/lib/goals/weight-goal'
import { cn } from '@/lib/utils'

type WeightGoalPathChartProps = {
  path: GoalPath
  /** Date d'arrivée affichée sous la cible (Premium) ; absente = non affichée. */
  targetDate?: Date | null
  className?: string
}

const HEIGHT = 216
const MARGIN = { top: 44, right: 20, bottom: 48, left: 12 }
/** Largeur réservée à l'étiquette « Aujourd'hui ». */
const LABEL_WIDTH = 76
const TARGET_RADIUS = 14
/** Écart minimal entre aujourd'hui et la cible : à quelques jours du but, les deux restent lisibles. */
const MIN_REMAINING_WIDTH = 60

function toPolyline(points: readonly { x: number; y: number }[]) {
  return points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
}

function PathLabel({
  x,
  y,
  title,
  detail,
  anchor,
}: {
  x: number
  y: number
  title: string
  detail: string
  anchor: 'start' | 'end'
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      className="tabular-nums"
      stroke="var(--surface)"
      strokeWidth={4}
      strokeLinejoin="round"
      paintOrder="stroke"
    >
      <tspan x={x} fontSize={14} fontWeight={700} fill="var(--text)">
        {title}
      </tspan>
      <tspan x={x} dy={15} fontSize={12} fill="var(--text2)">
        {detail}
      </tspan>
    </text>
  )
}

function GoalPathSvg({
  path,
  width,
  targetDate,
}: {
  path: GoalPath
  width: number
  targetDate?: Date | null
}) {
  const { past, current, target, steps, goalType, isReached } = path
  const start = past[0]!
  const all = [...past, target]
  const minTime = start.time
  const maxTime = Math.max(...all.map((point) => point.time))
  const minWeight = Math.min(...all.map((point) => point.weight))
  const maxWeight = Math.max(...all.map((point) => point.weight))
  const plotBottom = HEIGHT - MARGIN.bottom

  const plotWidth = width - MARGIN.left - MARGIN.right
  const pastWidth = isReached
    ? plotWidth
    : Math.min(
        ((current.time - minTime) / Math.max(1, maxTime - minTime)) * plotWidth,
        plotWidth - MIN_REMAINING_WIDTH,
      )
  const timeToX = (time: number) =>
    time <= current.time
      ? MARGIN.left + ((time - minTime) / Math.max(1, current.time - minTime)) * pastWidth
      : MARGIN.left +
        pastWidth +
        ((time - current.time) / Math.max(1, maxTime - current.time)) * (plotWidth - pastWidth)

  const toXY = ({ time, weight }: GoalPathPoint) => ({
    x: timeToX(time),
    y:
      plotBottom -
      ((weight - minWeight) / Math.max(0.1, maxWeight - minWeight)) * (plotBottom - MARGIN.top),
  })

  const pastXY = past.map(toXY)
  const startXY = pastXY[0]!
  const currentXY = pastXY[pastXY.length - 1]!
  const targetXY = toXY(target)
  const losing = goalType === 'lose'

  // Perte : la place libre est au-dessus de la courbe ; prise : en dessous.
  const currentLabelY = losing ? currentXY.y - 28 : currentXY.y + 24
  const currentLabelX = Math.min(currentXY.x + 4, width - LABEL_WIDTH)
  const showStartLabel = currentXY.x - startXY.x > LABEL_WIDTH

  return (
    <svg width={width} height={HEIGHT} aria-hidden className="block">
      <line
        x1={0}
        x2={width}
        y1={targetXY.y}
        y2={targetXY.y}
        stroke="var(--line)"
        strokeDasharray="3 5"
      />
      {pastXY.length > 1 ? (
        <>
          <polygon
            points={`${toPolyline(pastXY)} ${currentXY.x},${plotBottom + 8} ${startXY.x},${plotBottom + 8}`}
            fill="var(--accent-ui)"
            fillOpacity={0.14}
          />
          <polyline
            points={toPolyline(pastXY)}
            fill="none"
            stroke="var(--accent-ui)"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : null}
      {!isReached ? (
        <line
          x1={currentXY.x}
          y1={currentXY.y}
          x2={targetXY.x}
          y2={targetXY.y}
          stroke="var(--accent-ui)"
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray="1 8"
        />
      ) : null}

      {showStartLabel ? (
        <PathLabel
          x={startXY.x - MARGIN.left}
          y={losing ? startXY.y - 26 : startXY.y + 26}
          title={formatWeightKg(start.weight)}
          detail="Départ"
          anchor="start"
        />
      ) : null}

      {steps
        .filter((step) => !step.isTarget)
        .map((step) => {
          const { x, y } = toXY(step)
          return (
            <circle
              key={step.weight}
              cx={x}
              cy={y}
              r={6}
              fill={step.reached ? 'var(--sage)' : 'var(--surface)'}
              stroke={step.reached ? 'var(--surface)' : 'var(--accent-ui)'}
              strokeWidth={2}
            />
          )
        })}

      <circle cx={targetXY.x} cy={targetXY.y} r={TARGET_RADIUS} fill={isReached ? 'var(--sage)' : 'var(--accent-fill)'} />
      <Flag
        x={targetXY.x - 7}
        y={targetXY.y - 7}
        width={14}
        height={14}
        color={isReached ? 'var(--surface)' : 'var(--cta-fg)'}
      />
      <PathLabel
        x={width}
        y={losing ? targetXY.y + 30 : targetXY.y - 34}
        title={formatWeightKg(target.weight)}
        detail={
          isReached
            ? 'Atteint'
            : targetDate
              ? `Vers le ${format(targetDate, 'd MMM yyyy', { locale: fr })}`
              : 'Objectif'
        }
        anchor="end"
      />

      {!isReached ? (
        <>
          <circle
            cx={currentXY.x}
            cy={currentXY.y}
            r={8}
            fill="var(--accent-ui)"
            stroke="var(--surface)"
            strokeWidth={3}
          />
          <PathLabel
            x={currentLabelX}
            y={currentLabelY}
            title={formatWeightKg(current.weight)}
            detail="Aujourd’hui"
            anchor="start"
          />
        </>
      ) : null}
    </svg>
  )
}

function GoalPathSteps({ path }: { path: GoalPath }) {
  return (
    <ol className="mt-4 flex justify-between gap-1" aria-label="Étapes vers l’objectif">
      {path.steps.map((step) => {
        const isNext = step === path.nextStep
        const status = step.reached ? 'franchie' : isNext ? 'prochaine étape' : 'à venir'
        return (
          <li key={step.weight} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-full',
                step.reached ? 'bg-sage text-bg' : 'bg-surface2 text-text2',
                isNext && 'ring-2 ring-accent-ui',
              )}
              aria-hidden
            >
              {step.reached ? (
                <Check className="size-4" strokeWidth={3} />
              ) : step.isTarget ? (
                <Flag className="size-4" />
              ) : (
                <span className="size-2 rounded-full bg-text3" />
              )}
            </span>
            <span
              className={cn(
                'whitespace-nowrap text-xs tabular-nums',
                isNext ? 'font-bold text-foreground' : 'text-text2',
              )}
            >
              {formatWeightKg(step.weight)}
              <span className="sr-only">, {status}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Chemin complet vers l'objectif, toujours visible en entier : ce qui est fait (trait plein),
 * la position du jour, les étapes et la cible. Le détail semaine par semaine reste dans
 * `WeightProgressChart`.
 */
export function WeightGoalPathChart({ path, targetDate, className }: WeightGoalPathChartProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const node = containerRef.current
    if (!node) {
      return
    }
    const update = () => setWidth(node.clientWidth)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div className={className} data-testid="weight-goal-path">
      <ChartFigure summary={summarizeGoalPath(path)}>
        <div ref={containerRef} className="w-full overflow-hidden" style={{ height: HEIGHT }}>
          {width > 0 ? <GoalPathSvg path={path} width={width} targetDate={targetDate} /> : null}
        </div>
      </ChartFigure>
      <GoalPathSteps path={path} />
    </div>
  )
}
