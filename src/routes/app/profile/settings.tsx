import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { CoachRoleSection } from '@/components/profile/CoachRoleSection'
import { ChangePasswordForm } from '@/components/profile/ChangePasswordForm'
import { AccountLegalSupportSection } from '@/components/profile/AccountLegalSupportSection'
import { HeartRateSettingsCard } from '@/components/profile/HeartRateSettingsCard'
import { ProfileIdentitySection } from '@/components/profile/ProfileIdentitySection'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { PageHeader } from '@/design-system'
import { isGoogleOnlyAccount, useMyAuthProviders } from '@/hooks/useAuthProviders'
import { useMyProfile } from '@/hooks/useProfile'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/app/profile/settings')({
  component: AccountSettingsPage,
})

function AccountSettingsPage() {
  const { user } = useAuth()
  const { data: profile, isLoading, error } = useMyProfile()
  const { data: providerIds } = useMyAuthProviders()
  const email = user?.email ?? ''
  const googleOnly = isGoogleOnlyAccount(providerIds)

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-start gap-3">
        <Button
          variant="soft"
          size="icon"
          className="shrink-0"
          asChild
        >
          <Link to="/app/profile" aria-label="Retour au profil">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        </Button>
        <PageHeader
          title="Configuration du compte"
          description="Gérez votre identité et la sécurité de votre compte."
        />
      </div>

      {isLoading ? (
        <p className="text-sm text-text2">Chargement…</p>
      ) : null}

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {describeActionError(error, 'Erreur de chargement')}
        </p>
      ) : null}

      {profile ? <ProfileIdentitySection /> : null}

      <HeartRateSettingsCard />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Compte</CardTitle>
          <CardDescription className="text-sm">
            {googleOnly
              ? 'Vous vous connectez via Google.'
              : 'Modifiez votre mot de passe en confirmant votre mot de passe actuel.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {googleOnly ? (
            <p className="text-sm text-text2">
              La gestion du mot de passe se fait depuis votre compte Google.
            </p>
          ) : email ? (
            <ChangePasswordForm email={email} />
          ) : (
            <p className="text-sm text-text2">
              Aucune adresse email associée à ce compte.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Parrainage</CardTitle>
          <CardDescription className="text-sm">
            Estimez ce que vous rapporte le parrainage, en mois offerts ou en commission.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="soft" asChild>
            <Link to="/app/profile/parrainage" data-testid="referral-simulator-link">Simuler mes gains</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Connecteurs agents</CardTitle>
          <CardDescription className="text-sm">
            Autorisez Claude, ChatGPT ou Gemini à accéder à vos données RCoach.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="soft" asChild>
            <Link to="/app/profile/agents">Gérer les connecteurs</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Import</CardTitle>
          <CardDescription className="text-sm">
            Export CSV Hevy ou Strong : vous vérifiez la correspondance des exercices avant l’import.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="soft" asChild>
            <Link to="/app/import">Importer mon historique (Hevy, Strong)</Link>
          </Button>
        </CardContent>
      </Card>

      <CoachRoleSection />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Aide & légal</CardTitle>
          <CardDescription className="text-sm">
            Support, documents légaux, export de vos données et suppression de compte.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AccountLegalSupportSection />
        </CardContent>
      </Card>
    </div>
  )
}
