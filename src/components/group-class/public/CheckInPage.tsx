import { Link } from '@tanstack/react-router'
import { Check, CircleAlert, History, QrCode } from 'lucide-react'

import { CARD, InfoRow, Notice, SessionInfoRows, StatusHero } from '@/components/group-class/class-ui'
import { PublicClassShell } from '@/components/group-class/public/PublicClassShell'
import { Button } from '@/components/ui/button'
import { ListSkeleton } from '@/design-system'
import { useCheckInWithQr } from '@/hooks/useGroupClassBookings'
import { GroupClassError, describeClassError } from '@/lib/group-class/errors'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { PageMeta } from '@/lib/seo/PageMeta'

/** Page du QR code d'arrivée. Ouvrir l'adresse ne suffit pas : la personne confirme d'un appui. */
export function CheckInPage({ token }: { token: string }) {
  const { isAuthenticated, isLoading } = useAuth()
  const checkIn = useCheckInWithQr()
  const path = `/cours/presence/${token}`
  const meta = (
    <PageMeta noIndex path={path} title="Je suis là" description="Confirme ta présence à un cours collectif." />
  )
  const result = checkIn.data

  if (result) {
    return (
      <PublicClassShell
        returnTo={path}
        dock={
          <Button variant="pill" asChild>
            <Link to="/app">Terminé</Link>
          </Button>
        }
      >
        {meta}
        <StatusHero icon={Check} title="C’est noté, tu es là">
          Ton coach te voit dans la liste.
        </StatusHero>
        <section className={CARD}>
          <InfoRow icon={QrCode} title={result.title}>
            Avec {result.coach_name}
          </InfoRow>
          <SessionInfoRows session={{ ...result, venue_address: '' }} online={false} />
        </section>
        <Notice icon={History}>La séance rejoindra ton historique à la fin du cours.</Notice>
      </PublicClassShell>
    )
  }

  const code = checkIn.error instanceof GroupClassError ? checkIn.error.code : null
  const refused = code === 'refused' || code === 'invalid_link' || code === 'not_found'
  const dock = isLoading ? null : isAuthenticated ? (
    <Button variant="pill" disabled={checkIn.isPending} onClick={() => checkIn.mutate(token)}>
      <Check className="size-5" aria-hidden />
      {checkIn.isPending ? 'Envoi…' : checkIn.error ? 'Réessayer' : 'Je suis là'}
    </Button>
  ) : (
    <>
      <Button variant="pill" asChild>
        <Link to="/auth/register" search={{ returnTo: path }}>
          Créer mon compte gratuit
        </Link>
      </Button>
      <Button variant="tonal" asChild>
        <Link to="/auth/login" search={{ returnTo: path }}>
          J’ai déjà un compte
        </Link>
      </Button>
    </>
  )

  return (
    <PublicClassShell returnTo={path} dock={dock}>
      {meta}
      {isLoading ? (
        <ListSkeleton rows={2} label="Chargement" />
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-4">
          <StatusHero
            icon={refused ? CircleAlert : QrCode}
            tone="neutral"
            title={refused ? 'Ce QR code ne marche pas pour toi' : 'Tu es arrivé ?'}
          >
            {refused
              ? 'Il a peut-être été renouvelé, ou ce cours est réservé aux clients du coach. Montre cet écran au coach pour trouver une solution.'
              : isAuthenticated
                ? 'Confirme ta présence, même sans avoir réservé. La séance rejoindra ton historique à la fin du cours.'
                : 'Connecte-toi pour confirmer ta présence. La séance rejoindra ton historique à la fin du cours.'}
          </StatusHero>
          {checkIn.error && !refused ? (
            <Notice role="alert" tone="warning" icon={CircleAlert}>
              {describeClassError(checkIn.error)}
            </Notice>
          ) : null}
        </div>
      )}
    </PublicClassShell>
  )
}
