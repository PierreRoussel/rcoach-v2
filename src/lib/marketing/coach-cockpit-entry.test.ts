import { describe, expect, it } from 'vitest'

import { resolveCoachCockpitEntryTarget } from './coach-cockpit-entry'

describe('coach-cockpit-entry', () => {
  it('sends anonymous users to login with coach return path', () => {
    expect(resolveCoachCockpitEntryTarget(false)).toEqual({
      kind: 'login',
      to: '/auth/login',
      search: { returnTo: '/coach' },
    })
  })

  it('sends authenticated users directly to the cockpit', () => {
    expect(resolveCoachCockpitEntryTarget(true)).toEqual({
      kind: 'cockpit',
      to: '/coach',
    })
  })
})