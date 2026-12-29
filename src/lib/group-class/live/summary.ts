import type { LiveState } from '@/lib/group-class/live/types'

/** Durée réelle du cours, bornée aux horaires prévus : la même que celle qui sert à noter les présences. */
export function liveMinutes(state: Pick<LiveState, 'started_at' | 'ended_at' | 'session'>): number {
  if (!state.started_at) return 0
  const from = Math.max(Date.parse(state.started_at), Date.parse(state.session.starts_at))
  const end = Date.parse(state.session.ends_at)
  const to = state.ended_at ? Math.min(Date.parse(state.ended_at), end) : end
  return Math.max(0, Math.round((to - from) / 60_000))
}
