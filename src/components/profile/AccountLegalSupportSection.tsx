import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'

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
import { Button, buttonVariants } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form'
import { LegalLinksRow } from '@/components/legal/LegalLinksRow'
import { AccountDataExportSection } from '@/components/profile/AccountDataExportSection'
import { clearPrivateData } from '@/lib/cycle/private-store'
import { signOutAndClearLocalData } from '@/lib/auth/sign-out'
import { queryClient } from '@/lib/query-client'
import { PLAY_SUBSCRIPTIONS_URL } from '@/lib/billing/play-billing'
import {
  accountDeletionBillingNotice,
  deleteMyAccount,
} from '@/lib/legal/delete-my-account'
import { useSubscription } from '@/hooks/useSubscription'
import { StandaloneDocumentLink } from '@/components/legal/StandaloneDocumentLink'
import { LEGAL_PATHS, supportMailto } from '@/lib/legal/config'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { describeActionError } from '@/lib/ui/query-error'

export function AccountLegalSupportSection() {
  const { nhost, user } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const { data: subscription } = useSubscription()
  const billingNotice = accountDeletionBillingNotice(subscription)

  async function handleDeleteAccount() {
    setError(null)
    setIsDeleting(true)

    try {
      const userId = user?.id
      await deleteMyAccount(nhost)
      if (userId) await clearPrivateData(userId)
      await signOutAndClearLocalData({ nhost, queryClient, discardPendingSync: true })
      await navigate({ to: '/auth/login' })
    } catch (deleteError) {
      setError(
        describeActionError(deleteError, 'Impossible de supprimer le compte. Réessayez ou contactez le support.'),
      )
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button variant="soft" size="sm" asChild>
          <StandaloneDocumentLink path={LEGAL_PATHS.help}>
            Centre d&apos;aide
          </StandaloneDocumentLink>
        </Button>
        <Button variant="soft" size="sm" asChild>
          <a href={supportMailto('Support RCoach')}>Contacter le support</a>
        </Button>
      </div>

      <LegalLinksRow includeCgv className="justify-start" />

      <AccountDataExportSection />

      <div className="rounded-[12px] bg-surface2 p-4">
        <h3 className="text-sm font-semibold text-destructive">Supprimer mon compte</h3>
        <p className="mt-1 text-sm text-text2">
          Action définitive. Vos données seront supprimées sous 30 jours, sauf obligation légale. Exportez-les d’abord si vous souhaitez les conserver.
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="sm" className="mt-3" disabled={isDeleting}>
              Supprimer mon compte
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Supprimer définitivement votre compte ?</AlertDialogTitle>
              <AlertDialogDescription>
                Cette action est irréversible. Vos séances, nutrition, amis et abonnement seront
                perdus. Le suivi du cycle est effacé de cet appareil ; s’il existe sur un autre, effacez-le
                là-bas.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {billingNotice === 'play' ? (
              <div
                role="note"
                className="rounded-[12px] bg-surface2 p-3 text-sm text-text2"
              >
                <p className="font-semibold text-foreground">
                  Résiliez d’abord votre abonnement Google Play
                </p>
                <p className="mt-1">
                  Supprimer votre compte n’arrête pas les prélèvements Google Play. Résiliez
                  l’abonnement dans le Play Store avant de confirmer.
                </p>
                <a
                  href={PLAY_SUBSCRIPTIONS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex font-medium text-brand-accent underline-offset-2 hover:underline"
                >
                  Gérer mes abonnements Google Play
                </a>
              </div>
            ) : null}
            {billingNotice === 'stripe' ? (
              <p role="note" className="rounded-[12px] bg-surface2 p-3 text-sm text-text2">
                Votre abonnement Premium (paiement par carte) sera résilié automatiquement.
              </p>
            ) : null}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>Annuler</AlertDialogCancel>
              <AlertDialogAction
                className={buttonVariants({ variant: 'destructive' })}
                disabled={isDeleting}
                onClick={(event) => {
                  event.preventDefault()
                  void handleDeleteAccount()
                }}
              >
                {isDeleting ? 'Suppression…' : 'Confirmer la suppression'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {error ? <FormMessage className="mt-2">{error}</FormMessage> : null}
      </div>
    </div>
  )
}
