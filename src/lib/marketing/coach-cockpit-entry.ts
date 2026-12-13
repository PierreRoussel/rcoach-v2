import { COACH_COCKPIT_RETURN_TO } from '@/lib/auth/post-auth-redirect'

export type CoachCockpitEntryTarget =
  | { kind: 'cockpit'; to: '/coach' }
  | {
      kind: 'login'
      to: '/auth/login'
      search: { returnTo: typeof COACH_COCKPIT_RETURN_TO }
    }
  | {
      kind: 'register'
      to: '/auth/register'
      search: { returnTo: typeof COACH_COCKPIT_RETURN_TO }
    }

export function resolveCoachCockpitEntryTarget(
  isAuthenticated: boolean,
): CoachCockpitEntryTarget {
  if (isAuthenticated) {
    return { kind: 'cockpit', to: '/coach' }
  }

  return {
    kind: 'login',
    to: '/auth/login',
    search: { returnTo: COACH_COCKPIT_RETURN_TO },
  }
}

export function resolveCoachCockpitRegisterTarget(): Extract<
  CoachCockpitEntryTarget,
  { kind: 'register' }
> {
  return {
    kind: 'register',
    to: '/auth/register',
    search: { returnTo: COACH_COCKPIT_RETURN_TO },
  }
}