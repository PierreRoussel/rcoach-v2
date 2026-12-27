export const AGENT_SCOPES = [
  'read:workouts',
  'read:nutrition',
  'read:weight',
  'write:nutrition_targets',
  'write:goals',
  'write:schedule',
  'write:templates',
  'write:exercises',
] as const

export type AgentScope = (typeof AGENT_SCOPES)[number]

export const DEFAULT_PAT_SCOPES: AgentScope[] = [
  'read:workouts',
  'read:nutrition',
  'read:weight',
]

export const TOOL_REQUIRED_SCOPES: Record<string, AgentScope[]> = {
  list_recent_workouts: ['read:workouts'],
  get_workout_details: ['read:workouts'],
  get_weight_series: ['read:weight'],
  get_daily_nutrition: ['read:nutrition'],
  set_calorie_target: ['write:nutrition_targets'],
  set_weight_goal_deadline: ['write:goals'],
  find_or_create_exercise: ['write:exercises'],
  create_or_update_template: ['write:templates'],
  create_scheduled_session: ['write:schedule'],
  list_planned_sessions: ['read:workouts'],
  set_planned_loads: ['write:schedule'],
}

export function isAgentScope(value: string): value is AgentScope {
  return (AGENT_SCOPES as readonly string[]).includes(value)
}

export function normalizeScopes(input: unknown): AgentScope[] {
  if (!Array.isArray(input)) {
    return []
  }
  const out: AgentScope[] = []
  for (const item of input) {
    if (typeof item === 'string' && isAgentScope(item) && !out.includes(item)) {
      out.push(item)
    }
  }
  return out
}

export function hasRequiredScopes(
  granted: readonly string[],
  required: readonly AgentScope[],
): boolean {
  return required.every((scope) => granted.includes(scope))
}
