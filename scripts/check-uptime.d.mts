export interface UptimeCheck {
  name: string
  url: string
  init?: RequestInit
  expect: (body: string) => boolean
}

interface AttemptOptions {
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>
  timeoutMs?: number
}

export const UPTIME_CHECKS: UptimeCheck[]
export function runCheckOnce(check: UptimeCheck, options?: AttemptOptions): Promise<string | null>
export function runCheck(
  check: UptimeCheck,
  options?: AttemptOptions & { attempts?: number; delayMs?: number },
): Promise<{ name: string; ok: boolean; attempts: number; failure?: string }>
