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

export const SCOPE_LABELS_FR: Record<AgentScope, string> = {
  'read:workouts': 'Lire les séances',
  'read:nutrition': 'Lire la nutrition',
  'read:weight': 'Lire le poids',
  'write:nutrition_targets': 'Modifier l’objectif kcal',
  'write:goals': 'Modifier l’échéance d’objectif',
  'write:schedule': 'Planifier des séances',
  'write:templates': 'Créer des templates',
  'write:exercises': 'Créer des exercices',
}

export function isWriteScope(scope: AgentScope): boolean {
  return scope.startsWith('write:')
}
