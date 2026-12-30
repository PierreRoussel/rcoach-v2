export interface Change {
  file: string
  before: string | null
  after: string | null
  changedLines: string[]
}
export function refusal(change: Change): string | null
export function refusals(changes: Change[]): { file: string; reason: string }[]
