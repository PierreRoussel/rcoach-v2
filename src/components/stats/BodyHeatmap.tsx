import { lazy, Suspense, useLayoutEffect, useState } from 'react'

import {
  applyHumanBodyIntensities,
  bindHumanBodyRegionClick,
  regionFill,
} from '@/components/stats/human-body/muscle-region-map'
import '@/components/stats/human-body/human-body.css'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/**
 * La silhouette (≈ 290 kB de JSX) est chargée à la demande pour rester hors du
 * chunk critique. Les intensités sont appliquées dès que le nœud SVG est monté.
 */
const HumanBodySvg = lazy(() =>
  import('@/components/stats/human-body/HumanBodySvg').then((module) => ({
    default: module.HumanBodySvg,
  })),
)

function HumanBodySvgPlaceholder({ className }: { className?: string }) {
  return (
    <Skeleton
      aria-hidden
      data-testid="human-body-svg-placeholder"
      className={cn('aspect-[5/6] w-full rounded-[16px]', className)}
    />
  )
}

type HumanBodyHeatmapProps = {
  intensities: Record<string, number>
  className?: string
  compact?: boolean
  showLegend?: boolean
  showSideLabels?: boolean
  legendVariant?: 'stats' | 'exercise'
  selectedIntensityKey?: string | null
  onIntensityKeyClick?: (intensityKey: string) => void
}

export function HumanBodyHeatmap({
  intensities,
  className,
  compact = false,
  showLegend = true,
  showSideLabels = true,
  legendVariant = 'stats',
  selectedIntensityKey = null,
  onIntensityKeyClick,
}: HumanBodyHeatmapProps) {
  // State (et non ref) : le SVG arrive de façon asynchrone, les effets doivent
  // se relancer quand il est monté ou remplacé (bascule face/dos ↔ simple).
  const [svgNode, setSvgNode] = useState<SVGSVGElement | null>(null)

  useLayoutEffect(() => {
    if (svgNode) {
      applyHumanBodyIntensities(svgNode, intensities, { selectedIntensityKey })
    }
  }, [svgNode, intensities, selectedIntensityKey])

  useLayoutEffect(() => {
    if (!svgNode || !onIntensityKeyClick) {
      return undefined
    }

    return bindHumanBodyRegionClick(svgNode, onIntensityKeyClick)
  }, [svgNode, onIntensityKeyClick, intensities, selectedIntensityKey])

  const panelClassName = cn(
    'rounded-[20px] bg-surface2',
    compact ? 'p-2' : 'p-3 sm:p-4',
  )

  const sideLabelClassName =
    'text-center text-xs font-semibold tracking-[0.12em] text-text2 uppercase'

  return (
    <div
      className={cn(
        'human-body-heatmap',
        compact && 'human-body-heatmap--compact',
        className,
      )}
    >
      {showSideLabels ? (
        <div className={panelClassName}>
          <div
            className={cn(
              'human-body-labeled-frame',
              compact && 'human-body-labeled-frame--compact',
            )}
          >
            <div className="human-body-labeled-frame__content">
              <div className="human-body-labeled-frame__labels">
                <span className={sideLabelClassName}>Face</span>
                <span className={sideLabelClassName}>Dos</span>
              </div>
              <div className="human-body-labeled-frame__figure">
                <Suspense fallback={<HumanBodySvgPlaceholder className="h-full" />}>
                  <HumanBodySvg
                    svgRef={setSvgNode}
                    side="both"
                    className="human-body-svg--labeled"
                  />
                </Suspense>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className={panelClassName}>
          <Suspense fallback={<HumanBodySvgPlaceholder />}>
            <HumanBodySvg svgRef={setSvgNode} />
          </Suspense>
        </div>
      )}

      {showLegend ? (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-text2">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-full bg-surface2" />
            {legendVariant === 'stats' ? 'Peu travaille' : 'Peu sollicité'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block size-3 rounded-full"
              style={{ background: regionFill(1) }}
            />
            {legendVariant === 'stats' ? 'Plus travaille' : 'Zone ciblée'}
          </span>
        </div>
      ) : null}
    </div>
  )
}

type BodyHeatmapProps = {
  intensities: Record<string, number>
  className?: string
}

export function BodyHeatmap({ intensities, className }: BodyHeatmapProps) {
  return (
    <div className={cn('space-y-4', className)}>
      <HumanBodyHeatmap intensities={intensities} />
    </div>
  )
}
