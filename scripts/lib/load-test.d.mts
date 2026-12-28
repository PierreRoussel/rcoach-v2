export type LoadTestOptions = {
  url: string
  concurrency: number
  duration: number
  timeout: number
  paths: string[]
  allowProduction: boolean
}
export type LoadTestResult = { status: number | null; ms: number; cause?: string }
export type LoadTestSummary = {
  requests: number
  perSecond: number
  p50: number | null
  p95: number | null
  p99: number | null
  max: number | null
  errorRate: number
  causes: Record<string, number>
}
export const DEFAULTS: LoadTestOptions
export function parseArgs(argv: string[]): LoadTestOptions
export function isProductionTarget(url: string): boolean
export function resolveTargets(options: { url: string; paths: string[] }): string[]
export function percentile(sorted: number[], p: number): number | null
export function summarize(results: LoadTestResult[], elapsedMs: number): LoadTestSummary
