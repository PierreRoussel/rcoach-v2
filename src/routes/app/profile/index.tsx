import { createFileRoute, Link, useRouter, type LinkProps } from '@tanstack/react-router'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'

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
import { ATHLETE_HELP_PATH } from '@/lib/help/help-meta'
import { LEGAL_PATHS } from '@/lib/legal/config'
import { ProfileSubscriptionHighlightCard } from '@/components/profile/ProfileSubscriptionHighlightCard'
import { UserMeasurementsSection } from '@/components/profile/UserMeasurementsSection'
import { WearWatchSetupCard } from '@/components/wear/WearWatchSetupCard'
import { ProfileIdentitySection } from '@/components/profile/ProfileIdentitySection'
import { ThemePicker, ThemeSetting } from '@/design-system'
import { themeSupportsColorModePreference } from '@/design-system/themes'
import { useTheme } from '@/design-system/theme-provider'
import { useMyProfile, useUpdateProfile } from '@/hooks/useProfile'
import { setPrivate, usePrivateStore } from '@/lib/cycle/private-store'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { askKeepPrivateData } from '@/lib/cycle/actions'
import { signOutAndClearLocalData } from '@/lib/auth/sign-out'
import { confirmSignOutWithActiveWorkout } from '@/lib/workout/replace-active-workout'
import { confirmSignOutWithPendingNutrition } from '@/lib/nutrition/sign-out-pending-nutrition'
import { runNutritionSync } from '@/hooks/useNutritionSync'
import { queryClient } from '@/lib/query-client'
import { describeActionError } from '@/lib/ui/query-error'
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
        describeActionError(saveError, 'Impossible de mettre à jour la préférence.'),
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
  const { nhost, user } = useAuth()

  async function handleSignOut() {
    if (!(await confirmSignOutWithActiveWorkout())) return
    // Les modifications nutrition non envoyées sont effacées à la déconnexion.
    if (
      !(await confirmSignOutWithPendingNutrition({
        userId: user?.id ?? null,
        sync: () => runNutritionSync(nhost, queryClient),
      }))
    ) {
      return
    }
    await askKeepPrivateData(user?.id ?? null)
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

function ProfileGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="space-y-3" aria-label={label}>
      <h2 className="m-0 px-1 text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
        {label}
      </h2>
      {children}
    </section>
  )
}

function ProfileLinkRow({
  to,
  title,
  description,
}: {
  to: LinkProps['to']
  title: string
  description: string
}) {
  return (
    <Link
      to={to}
      className="flex min-h-14 items-center gap-3 py-2 text-text no-underline"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">{title}</span>
        <span className="block text-[13px] text-text2">{description}</span>
      </span>
      <ChevronRight className="size-[18px] shrink-0 text-text2" strokeWidth={1.75} aria-hidden />
    </Link>
  )
}

function ProfilePage() {
  const router = useRouter()
  const { themeId } = useTheme()
  const showColorModeSetting = themeSupportsColorModePreference(themeId)
  const { data: profile } = useMyProfile()
  const feelingHidden = usePrivateStore((state) => state.feelingHidden)

  // Le profil s'ouvre depuis l'avatar d'un onglet : « Retour » y ramène, sinon Home.
  function handleBack() {
    if (window.history.length > 1) {
      router.history.back()
      return
    }
    void router.navigate({ to: '/app' })
  }

  return (
    <div className="space-y-4">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="bg-surface"
        aria-label="Retour"
        onClick={handleBack}
      >
        <ArrowLeft className="size-5" strokeWidth={1.75} aria-hidden />
      </Button>

      <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
        Profil
      </h1>

      <ProfileIdentitySection />

      <ProfileGroup label="Mon suivi">
        <UserMeasurementsSection />
        <Card>
          <CardContent className="divide-y divide-line py-1 [&:last-child]:pb-1">
            <ProfileLinkRow
              to="/app/suivi"
              title="Mon cycle"
              description="Facultatif. Reste sur ce téléphone."
            />
            <ProfileLinkRow
              to="/app/diet/settings"
              title="Objectifs nutrition"
              description="Calories et macros."
            />
            <div className="flex items-start justify-between gap-4 py-3">
              <div className="space-y-1">
                <Label htmlFor="feelingEnabled">Forme du jour</Label>
                <p className="text-sm text-text2">Trois visages avant votre séance, pour l’ajuster si besoin.</p>
              </div>
              <Switch id="feelingEnabled" checked={!feelingHidden} onCheckedChange={(on) => void setPrivate({ feelingHidden: !on })} />
            </div>
            <div className="py-3">
              {profile ? <RpePreferenceToggle key={profile.id} profile={profile} /> : null}
            </div>
          </CardContent>
        </Card>
      </ProfileGroup>

      <ProfileGroup label="Appareils">
        <HealthConnectProfileCard />
        <WearWatchSetupCard />
      </ProfileGroup>

      <ProfileGroup label="Compte">
        <ProfileSubscriptionHighlightCard />
        <Card>
          <CardContent className="py-1 [&:last-child]:pb-1">
            <ProfileLinkRow
              to="/app/profile/settings"
              title="Compte et sécurité"
              description="Identité, mot de passe, connecteurs."
            />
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
      </ProfileGroup>

      <ProfileGroup label="Aide">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Aide & support</CardTitle>
            <CardDescription className="text-sm">
              Guides pas à pas, questions, légal et contact.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="soft" asChild>
              <StandaloneDocumentLink path={ATHLETE_HELP_PATH} data-testid="profile-athlete-help-link">
                Guides de l&apos;application
              </StandaloneDocumentLink>
            </Button>
            <Button variant="soft" asChild>
              <StandaloneDocumentLink path={LEGAL_PATHS.help}>
                Ouvrir le centre d&apos;aide
              </StandaloneDocumentLink>
            </Button>
          </CardContent>
        </Card>
        <LogoutSection />
      </ProfileGroup>
    </div>
  )
}
