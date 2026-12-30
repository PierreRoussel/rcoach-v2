export interface CheckRun {
  id: number
  name: string
  status: string
  conclusion: string | null
  details_url: string
  app?: { slug: string }
}
interface Outcome {
  failed: boolean
  conclusion: string | null
  url: string
}
export function deployOutcome(checkRuns: CheckRun[]): Outcome | null
export function isRepairCommit(message: string): boolean
export function waitForDeploy(
  readCheckRuns: () => Promise<CheckRun[]>,
  options?: { attempts?: number; delayMs?: number },
): Promise<Outcome | null>
