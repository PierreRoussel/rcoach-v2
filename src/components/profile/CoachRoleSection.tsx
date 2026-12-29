import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'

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
import { useCoachClients } from '@/hooks/useCoach'
import {
  useCoachNotificationSettings,
  useUpdateCoachNotificationSettings,
} from '@/hooks/useCoachNotificationSettings'
import { useMyProfile, useUpdateProfile } from '@/hooks/useProfile'
import {
  COACH_DOWNGRADE_BLOCKED_MESSAGE,
  COACH_HAS_GROUP_CLASSES_MESSAGE,
  coachLeaveState,
  COACH_WELCOME_PATH,
  hasUpcomingGroupClassesError,
  isCoachDowngradeBlockedError,
} from '@/lib/coach/coach-access'
import { requestConfirm } from '@/lib/ui/confirm-store'

/**
 * P2-05 — repasser de coach à athlète seul. Le trigger serveur
 * `profiles_guard_coach_downgrade` refuse tant que des clients sont actifs ;
 * l'UI l'anticipe (bouton désactivé + lien vers les clients) et affiche le
 * message serveur si l'état a changé entre-temps.
 */
export function CoachRoleSection() {
  const { data: profile } = useMyProfile()
  const isCoach = profile?.role === 'coach' || profile?.role === 'both'
  const { data: clients } = useCoachClients()
  const updateProfile = useUpdateProfile()
  const [error, setError] = useState<string | null>(null)
  const { data: notifications } = useCoachNotificationSettings(isCoach)
  const updateNotifications = useUpdateCoachNotificationSettings()

  const activeCount = clients ? clients.filter((client) => client.status === 'active').length : null
  const state = coachLeaveState(profile?.role, isCoach ? activeCount : null)
  if (!profile) return null
  if (profile.role === 'athlete') return <CoachActivationCard />
  if (state === 'hidden') return null

  async function leave() {
    if (!profile) return
    const confirmed = await requestConfirm({
      title: 'Quitter l’espace coach ?',
      description:
        'Vous garderez vos séances et votre historique. L’espace coach ne sera plus accessible ; vous pourrez le réactiver depuis la page « Pour les coachs ».',
      confirmLabel: 'Repasser en athlète',
      destructive: true,
    })
    if (!confirmed) return
    setError(null)
    try {
      await updateProfile.mutateAsync({ profileId: profile.id, changes: { role: 'athlete' } })
    } catch (leaveError) {
      setError(
        isCoachDowngradeBlockedError(leaveError)
          ? COACH_DOWNGRADE_BLOCKED_MESSAGE
          : hasUpcomingGroupClassesError(leaveError)
            ? COACH_HAS_GROUP_CLASSES_MESSAGE
            : 'Action impossible. Vérifiez votre connexion puis réessayez.',
      )
    }
  }

  return (
    <Card data-testid="coach-role-section">
      <CardHeader>
        <CardTitle className="text-base">Espace coach</CardTitle>
        <CardDescription className="text-sm">
          Profil pro, notifications et retour en compte athlète seul.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Link
          to="/app/profile/coach-pro"
          className="flex items-center justify-between gap-3 rounded-2xl bg-surface2 px-4 py-3 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
          data-testid="coach-pro-profile-link"
        >
          <span>
            Profil pro
            <span className="block text-xs font-normal text-text2">
              Nom affiché, spécialités, activité.
            </span>
          </span>
          <ChevronRight className="size-4 text-text3" aria-hidden />
        </Link>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="coach-email-notifications" className="text-sm">
            Email quand un client accepte ou quitte
          </Label>
          <Switch
            id="coach-email-notifications"
            checked={notifications?.emailEnabled ?? true}
            disabled={!notifications || updateNotifications.isPending}
            onCheckedChange={(checked) => updateNotifications.mutate(checked)}
          />
        </div>
        {state === 'blocked' ? (
          <p className="text-sm text-text2">
            {COACH_DOWNGRADE_BLOCKED_MESSAGE} ({activeCount} client{activeCount === 1 ? '' : 's'} actif
            {activeCount === 1 ? '' : 's'}){' '}
            <Link to="/coach/clients" className="underline">
              Gérer mes clients
            </Link>
          </p>
        ) : null}
        <Button
          variant="soft"
          disabled={state !== 'allowed' || updateProfile.isPending}
          onClick={() => void leave()}
        >
          Repasser en athlète seul
        </Button>
        {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}
      </CardContent>
    </Card>
  )
}

/** Athlète : activer l'espace coach → onboarding (rôle `both` posé à la fin). */
function CoachActivationCard() {
  return (
    <Card data-testid="coach-activation-section">
      <CardHeader>
        <CardTitle className="text-base">Espace coach</CardTitle>
        <CardDescription className="text-sm">
          Suivez vos clients, leurs séances et leurs programmes depuis le web.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="soft" asChild>
          <Link to={COACH_WELCOME_PATH}>Activer mon espace coach</Link>
        </Button>
      </CardContent>
    </Card>
  )
}
