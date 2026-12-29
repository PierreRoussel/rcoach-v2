import { Link } from '@tanstack/react-router'
import { Mail } from 'lucide-react'

import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton'
import { ClassSheet } from '@/components/group-class/ClassSheet'
import { Button } from '@/components/ui/button'
import { formatDay } from '@/lib/group-class/format'
import type { PublicSession } from '@/lib/group-class/types'

/** Le compte vient au moment de réserver. Au retour, un dernier appui confirme : l'URL ne réserve jamais. */
export function SignUpSheet({
  session,
  returnTo,
  onClose,
}: {
  session: PublicSession
  returnTo: string
  onClose: () => void
}) {
  return (
    <ClassSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Crée ton compte pour garder ta place"
      description={`C’est gratuit. Tu reviens ici, sur la séance du ${formatDay(session.starts_at, session.time_zone)}, pour confirmer.`}
    >
      <Button variant="pill" asChild>
        <Link to="/auth/register" search={{ returnTo }}>
          <Mail className="size-5" aria-hidden />
          Continuer avec mon email
        </Link>
      </Button>
      <GoogleSignInButton returnTo={returnTo} />
      <Button variant="ghost" asChild>
        <Link to="/auth/login" search={{ returnTo }}>
          J’ai déjà un compte
        </Link>
      </Button>
    </ClassSheet>
  )
}
