import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'

import { CoachInvitationsBanner } from '@/components/app/CoachInvitationsBanner'
import { FeatureSlidesCarousel } from '@/components/onboarding/FeatureSlidesCarousel'
import { OnboardingSetupScreen } from '@/components/onboarding/OnboardingSetupScreen'
import { ProfileOnboardingSteps } from '@/components/onboarding/ProfileOnboardingSteps'
import { useCurrentWeightKg } from '@/hooks/useWeightGoal'
import { useUserMeasurements } from '@/hooks/useUserMeasurements'
import { trackFunnelStep } from '@/lib/analytics/funnel'
import {
  redirectIfAppOnboardingComplete,
  requireAuthenticatedUser,
} from '@/lib/auth/guards'
import { completeAppOnboarding } from '@/lib/onboarding/complete-onboarding'
import {
  createEmptyProfileOnboardingForm,
  hasStoredOnboardingBodyData,
  profileOnboardingFormFromStoredBodyData,
  type ProfileOnboardingFormData,
} from '@/lib/onboarding/profile-form'
import {
  clearResolutionLead,
  prefillOnboardingFromLead,
  readResolutionLead,
} from '@/lib/marketing/resolution-lead'
import { resolveOnboardingProfileId } from '@/lib/onboarding/resolve-profile-id'
import { resolveDisplayName } from '@/lib/profile/resolve-display-name'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { useMyProfile } from '@/hooks/useProfile'

export const Route = createFileRoute('/app/onboarding')({
  beforeLoad: async () => {
    await requireAuthenticatedUser()
    await redirectIfAppOnboardingComplete()
  },
  component: OnboardingPage,
})

type OnboardingPhase = 'slides' | 'profile-check' | 'profile' | 'setup'

function OnboardingPage() {
  const { nhost, user, isLoading: authLoading } = useAuth()
  const { data: profile } = useMyProfile()
  const { data: userMeasurements, isLoading: userMeasurementsLoading } = useUserMeasurements()
  const currentWeightKg = useCurrentWeightKg()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [phase, setPhase] = useState<OnboardingPhase>('slides')
  const [pendingForm, setPendingForm] = useState<ProfileOnboardingFormData | null>(null)

  const displayName = resolveDisplayName(profile?.display_name, user)

  const beginSetup = useCallback((data: ProfileOnboardingFormData) => {
    setPendingForm(data)
    setPhase('setup')
  }, [])

  const continueAfterSlides = useCallback(() => {
    if (hasStoredOnboardingBodyData(userMeasurements)) {
      beginSetup(createEmptyProfileOnboardingForm())
      return
    }

    setPhase('profile')
  }, [beginSetup, userMeasurements])

  const advanceFromSlides = useCallback(() => {
    if (userMeasurementsLoading) {
      setPhase('profile-check')
      return
    }

    continueAfterSlides()
  }, [continueAfterSlides, userMeasurementsLoading])

  useEffect(() => {
    if (phase !== 'profile-check' || userMeasurementsLoading) {
      return
    }

    continueAfterSlides()
  }, [
    continueAfterSlides,
    userMeasurementsLoading,
    phase,
  ])

  const persistPendingForm = useCallback(async () => {
    if (!pendingForm) {
      throw new Error('Aucune donnée de profil à enregistrer.')
    }

    const profileId = await resolveOnboardingProfileId(nhost, user?.id, profile?.id)

    await completeAppOnboarding(nhost, profileId, pendingForm)
    trackFunnelStep('onboarding_completed')
    clearResolutionLead()

    await queryClient.invalidateQueries({ queryKey: ['profile', 'me'] })
    await queryClient.invalidateQueries({ queryKey: ['user-measurements'] })
    await queryClient.invalidateQueries({ queryKey: ['weight-entries'] })
    await queryClient.invalidateQueries({ queryKey: ['nutrition-settings'] })
  }, [nhost, pendingForm, profile?.id, queryClient, user?.id])

  async function goToApp() {
    await navigate({ to: '/app' })
  }

  if (phase === 'slides') {
    return (
      <FeatureSlidesCarousel
        onComplete={advanceFromSlides}
        onSkip={advanceFromSlides}
      />
    )
  }

  if (phase === 'profile-check') {
    return (
      <div className="flex min-h-svh items-center justify-center bg-bg px-6 text-center">
        <p className="text-sm text-text2">Préparation de votre profil…</p>
      </div>
    )
  }

  if (phase === 'setup' && pendingForm) {
    return (
      <OnboardingSetupScreen
        displayName={displayName}
        onPersist={persistPendingForm}
        onContinue={() => void goToApp()}
      />
    )
  }

  if (authLoading || !user?.id) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-bg px-6 text-center">
        <p className="text-sm text-text2">Préparation de votre profil…</p>
      </div>
    )
  }

  return (
    <>
      {/* P2-04 : une invitation coach en attente est visible dès l'onboarding. */}
      <div className="mx-auto max-w-lg px-5 pt-safe-header empty:hidden">
        <CoachInvitationsBanner />
      </div>
      <ProfileOnboardingSteps
        initialForm={prefillOnboardingFromLead(
          profileOnboardingFormFromStoredBodyData(userMeasurements, currentWeightKg),
          readResolutionLead(),
        )}
        onComplete={async (data) => {
          beginSetup(data)
        }}
        onSkipAll={async () => {
          beginSetup(createEmptyProfileOnboardingForm())
        }}
      />
    </>
  )
}
