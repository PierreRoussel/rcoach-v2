export type BudgetMetric = 'entryJs' | 'initialJs' | 'entryCss' | 'largestChunk' | 'totalJs'
export type BundleMetrics = Record<BudgetMetric, number>

export const BUDGET_METRICS: readonly BudgetMetric[]
export const DEFAULT_HEADROOM: number
export function gzipSize(buffer: Uint8Array | string): number
export function parseIndexHtmlAssets(html: string): {
  entryJs: string[]
  preloadJs: string[]
  css: string[]
}
export function measureDist(distDir: string): {
  metrics: BundleMetrics
  largestChunkName: string
  entryName: string
}
export function budgetsFromMetrics(metrics: BundleMetrics, headroom?: number): BundleMetrics
export function compareToBudget(
  metrics: BundleMetrics,
  budget: Partial<BundleMetrics> | undefined,
): {
  ok: boolean
  rows: Array<{ metric: BudgetMetric; actual: number; budget: number | undefined; ok: boolean }>
}
export function formatKiB(bytes: number): string
export function formatReport(target: string, result: ReturnType<typeof compareToBudget>): string
