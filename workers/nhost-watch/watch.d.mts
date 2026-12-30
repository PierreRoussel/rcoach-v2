export interface Down {
  name: string
  reason: string
}
export interface WatchState {
  failures: number
  successes: number
  since: number | null
  notified: boolean
  wakes: number[]
  retryAt: number
}
type Fetch = (url: string, init?: RequestInit) => Promise<Response>

export function initialState(): WatchState
export function probeAll(fetchImpl?: Fetch): Promise<Down[]>
export function decide(previous: WatchState, down: Down[], now: number): { state: WatchState; wake: boolean }
export function wakeClaude(target: { url: string; token: string; text: string }, fetchImpl?: Fetch): Promise<void>
export function tick(options: {
  state?: WatchState
  save: (state: WatchState) => Promise<void>
  env: { CLAUDE_REPAIR_URL?: string; CLAUDE_REPAIR_TOKEN?: string }
  now?: number
  fetchImpl?: Fetch
}): Promise<{ down: Down[]; wake: boolean; state: WatchState }>
