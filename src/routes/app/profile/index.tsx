import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { HealthConnectProfileCard } from '@/components/health/HealthConnectProfileCard'
import { StandaloneDocumentLink } from '@/components/legal/StandaloneDocumentLink'
import { LEGAL_PATHS } from '@/lib/legal/config'
import { ProfileSubscriptionHighlightCard } from '@/components/profile/ProfileSubscriptionHighlightCard'
import { UserMeasurementsSection } from '@/components/profile/UserMeasurementsSection'
import { WearWatchSetupCard } from '@/components/wear/WearWatchSetupCard'
import { ClaimCoachInviteCard } from '@/components/profile/ClaimCoachInviteCard'
import { MyCoachCard } from '@/components/profile/MyCoachCard'
import { FriendsSection } from '@/components/social/FriendsSection'
import { ProfileIdentitySection } from '@/components/profile/ProfileIdentitySection'
import { ThemePicker, ThemeSetting } from '@/design-system'
import { themeSupportsColorModePreference } from '@/design-system/themes'
import { useTheme } from '@/design-system/theme-provider'
import { WorkoutCalendarPanel } from '@/components/schedule/CalendarDayDetail'
import { useMyProfile, useUpdateProfile } from '@/hooks/useProfile'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { signOutAndClearLocalData } from '@/lib/auth/sign-out'
import { confirmSignOutWithActiveWorkout } from '@/lib/workout/replace-active-workout'
import { queryClient } from '@/lib/query-client'
export const Route = createFileRoute('/app/profile/')({
  component: ProfilePage,
})

function RpePreferenceToggle({
  profile,
}: {
  profile: NonNullable<ReturnType<typeof useMyProfile>['data']>
}) {
  const updateProfile = useUpdateProfile()
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleToggle(checked: boolean) {
    setSuccessMessage(null)
    setError(null)

    try {
      await updateProfile.mutateAsync({
        profileId: profile.id,
        changes: { rpe_enabled: checked },
      })
      setSuccessMessage(checked ? 'Suivi RPE activé.' : 'Suivi RPE désactivé.')
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Impossible de mettre à jour la préférence.',
      )
    }
  }

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-1">
        <Label htmlFor="rpeEnabled">Suivi du RPE</Label>
        <p className="text-sm text-text2">
          Évaluez l&apos;effort perçu de 1 à 10 à chaque série.
        </p>
        {successMessage ? (
          <FeedbackMessage variant="success">{successMessage}</FeedbackMessage>
        ) : null}
        {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}
      </div>
      <Switch
        id="rpeEnabled"
        checked={profile.rpe_enabled}
        disabled={updateProfile.isPending}
        onCheckedChange={(checked) => void handleToggle(checked)}
      />
    </div>
  )
}

function LogoutSection() {
  const { nhost } = useAuth()

  async function handleSignOut() {
    if (!(await confirmSignOutWithActiveWorkout())) return
    await signOutAndClearLocalData({ nhost, queryClient })
    window.location.href = '/auth/login'
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Session</CardTitle>
        <CardDescription className="text-sm">Quitter ce compte sur cet appareil.</CardDescription>
      </CardHeader>
      <CardContent>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="soft" className="w-full text-destructive">
              Se déconnecter
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Se déconnecter ?</AlertDialogTitle>
              <AlertDialogDescription>
                Voulez-vous vraiment vous déconnecter ?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Annuler</AlertDialogCancel>
              <AlertDialogAction onClick={() => void handleSignOut()}>
                Se déconnecter
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}

function ProfilePage() {
  const { themeId } = useTheme()
  const showColorModeSetting = themeSupportsColorModePreference(themeId)
  const { data: profile } = useMyProfile()

  return (
    <div className="space-y-4">
      <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
        Profil
      </h1>

      <ProfileIdentitySection />

      <MyCoachCard />
      <ClaimCoachInviteCard />

      <FriendsSection />

      <UserMeasurementsSection />

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base">Calendrier</CardTitle>
              <CardDescription className="text-sm">
                Régularité et séances prévues.
              </CardDescription>
            </div>
            <Button variant="soft" size="sm" className="shrink-0" asChild>
              <Link to="/app/planning">Planning</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <WorkoutCalendarPanel mode="compact" />
        </CardContent>
      </Card>

      <HealthConnectProfileCard />

      <ProfileSubscriptionHighlightCard />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Nutrition</CardTitle>
          <CardDescription className="text-sm">
            Objectifs et macros.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="soft" asChild>
            <Link to="/app/diet/settings">Réglages nutrition</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configurer le compte</CardTitle>
          <CardDescription className="text-sm">
            Identité et sécurité.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="soft" asChild>
            <Link to="/app/profile/settings">Ouvrir la configuration</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Entraînement</CardTitle>
          <CardDescription className="text-sm">
            Suivi de vos séances.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {profile ? <RpePreferenceToggle key={profile.id} profile={profile} /> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Apparence</CardTitle>
          <CardDescription className="text-sm">
            Mode clair / sombre et couleur primaire.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Couleur primaire</Label>
            <ThemePicker />
          </div>

          {showColorModeSetting ? (
            <div className="space-y-2">
              <Label>Mode clair / sombre</Label>
              <ThemeSetting />
            </div>
          ) : null}
        </CardContent>
      </Card>

      <WearWatchSetupCard />

      <LogoutSection />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Aide & support</CardTitle>
          <CardDescription className="text-sm">Questions, légal et contact.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="soft" asChild>
            <StandaloneDocumentLink path={LEGAL_PATHS.help}>
              Ouvrir le centre d&apos;aide
            </StandaloneDocumentLink>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
