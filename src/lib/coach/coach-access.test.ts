import { describe, expect, it } from 'vitest'

import {
  COACH_LANDING_PATH,
  coachActivationRole,
  coachLeaveState,
  coachSectionRedirect,
  resolveCoachAccess,
} from '@/lib/coach/coach-access'

describe('resolveCoachAccess', () => {
  it('grants coach, both and admin', () => {
    for (const role of ['coach', 'both', 'admin'] as const) {
      expect(resolveCoachAccess({ isAuthenticated: true, profile: { role }, isLoading: false })).toBe('granted')
    }
  })

  it('shows the landing to athletes', () => {
    expect(resolveCoachAccess({ isAuthenticated: true, profile: { role: 'athlete' }, isLoading: false })).toBe(
      'landing',
    )
  })

  it('never grants while the profile is loading', () => {
    expect(resolveCoachAccess({ isAuthenticated: true, profile: undefined, isLoading: true })).toBe('loading')
  })

  it('falls back to the landing when the profile is missing (error, no row)', () => {
    expect(resolveCoachAccess({ isAuthenticated: true, profile: null, isLoading: false })).toBe('landing')
    expect(resolveCoachAccess({ isAuthenticated: true, profile: undefined, isLoading: false })).toBe('landing')
  })

  it('keeps a cached athlete on the landing during a refetch', () => {
    expect(resolveCoachAccess({ isAuthenticated: true, profile: { role: 'athlete' }, isLoading: true })).toBe(
      'landing',
    )
  })
})

describe('resolveCoachAccess — visiteur anonyme', () => {
  it('shows the landing instead of redirecting to login', () => {
    expect(
      resolveCoachAccess({ isAuthenticated: false, profile: undefined, isLoading: false }),
    ).toBe('landing')
  })

  it('waits for auth boot before deciding', () => {
    expect(
      resolveCoachAccess({ isAuthenticated: false, profile: undefined, isLoading: true }),
    ).toBe('loading')
  })

  it('ignores a stale coach profile once signed out', () => {
    expect(
      resolveCoachAccess({ isAuthenticated: false, profile: { role: 'coach' }, isLoading: false }),
    ).toBe('landing')
  })
})

describe('coachSectionRedirect', () => {
  it('sends anonymous visitors to the website landing, not to login', () => {
    expect(coachSectionRedirect({ hasSession: false, profile: undefined })).toBe('/pour-les-coachs')
    expect(COACH_LANDING_PATH).toBe('/pour-les-coachs')
  })

  it('sends athletes and unreadable profiles to the landing', () => {
    expect(coachSectionRedirect({ hasSession: true, profile: { role: 'athlete' } })).toBe(
      COACH_LANDING_PATH,
    )
    expect(coachSectionRedirect({ hasSession: true, profile: null })).toBe(COACH_LANDING_PATH)
  })

  it('lets coach, both and admin into the ERP', () => {
    for (const role of ['coach', 'both', 'admin'] as const) {
      expect(coachSectionRedirect({ hasSession: true, profile: { role } })).toBeNull()
    }
  })

  it('ignores a cached coach profile without session', () => {
    expect(coachSectionRedirect({ hasSession: false, profile: { role: 'coach' } })).toBe(
      COACH_LANDING_PATH,
    )
  })
})

describe('coachActivationRole', () => {
  it('upgrades an athlete to both so /app stays available', () => {
    expect(coachActivationRole('athlete')).toBe('both')
    expect(coachActivationRole(undefined)).toBe('both')
  })

  it('leaves coaches and admins untouched', () => {
    expect(coachActivationRole('coach')).toBeNull()
    expect(coachActivationRole('both')).toBeNull()
    expect(coachActivationRole('admin')).toBeNull()
  })
})

describe('retour coach → athlète (P2-05)', () => {
  it('bloqué tant que des clients sont actifs', async () => {
    const { canLeaveCoachRole, isCoachDowngradeBlockedError } = await import('./coach-access')
    expect(canLeaveCoachRole(2)).toBe(false)
    expect(canLeaveCoachRole(0)).toBe(true)
    expect(isCoachDowngradeBlockedError(new Error('database error: coach_has_active_clients: ...'))).toBe(true)
    expect(isCoachDowngradeBlockedError(new Error('autre'))).toBe(false)
  })
})

describe('coachLeaveState (P2-05, UI paramètres)', () => {
  it('masqué hors coach, bloqué avec clients actifs, autorisé sinon', () => {
    expect(coachLeaveState('athlete', 0)).toBe('hidden')
    expect(coachLeaveState('admin', 0)).toBe('hidden')
    expect(coachLeaveState('both', null)).toBe('loading')
    expect(coachLeaveState('coach', 3)).toBe('blocked')
    expect(coachLeaveState('both', 0)).toBe('allowed')
  })
})

describe('activation coach — intention et garde bienvenue', () => {
  it('lit ?activate=1 sous ses formes sérialisées', async () => {
    const { hasActivationIntent } = await import('@/lib/coach/coach-access')
    expect(hasActivationIntent({ activate: 1 })).toBe(true)
    expect(hasActivationIntent({ activate: '1' })).toBe(true)
    expect(hasActivationIntent({ activate: '0' })).toBe(false)
    expect(hasActivationIntent(undefined)).toBe(false)
  })

  it('coachSectionRedirect : athlète + intention → onboarding', async () => {
    const { coachSectionRedirect } = await import('@/lib/coach/coach-access')
    expect(coachSectionRedirect({ hasSession: true, profile: { role: 'athlete' }, activate: true })).toBe(
      '/coach/bienvenue',
    )
    expect(coachSectionRedirect({ hasSession: true, profile: { role: 'athlete' } })).toBe('/pour-les-coachs')
    expect(coachSectionRedirect({ hasSession: false, profile: null, activate: true })).toBe('/pour-les-coachs')
    expect(coachSectionRedirect({ hasSession: true, profile: { role: 'both' }, activate: true })).toBeNull()
  })

  it('coachWelcomeRedirect : seul un coach ayant terminé repart sur /coach', async () => {
    const { coachWelcomeRedirect } = await import('@/lib/coach/coach-access')
    expect(coachWelcomeRedirect({ profile: { role: 'both' }, onboardingCompletedAt: '2026-01-01' })).toBe('/coach')
    expect(coachWelcomeRedirect({ profile: { role: 'coach' }, onboardingCompletedAt: null })).toBeNull()
    expect(coachWelcomeRedirect({ profile: { role: 'athlete' }, onboardingCompletedAt: '2026-01-01' })).toBeNull()
  })
})
