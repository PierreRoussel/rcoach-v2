import { Link2Off, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'

import { DeadEnd } from '@/components/group-class/class-ui'
import { CoachLive } from '@/components/group-class/live/CoachLive'
import { LiveEntry } from '@/components/group-class/live/LiveEntry'
import { ParticipantLive } from '@/components/group-class/live/ParticipantLive'
import { PublicClassShell } from '@/components/group-class/public/PublicClassShell'
import { Button } from '@/components/ui/button'
import { GlobalConfirmDialog } from '@/components/ui/GlobalConfirmDialog'
import { ListSkeleton } from '@/design-system'
import { useLiveRoom } from '@/hooks/useLiveRoom'
import { GroupClassError, describeClassError } from '@/lib/group-class/errors'
import { forgetGuestToken, guestTokenFromHash, readGuestToken, saveGuestToken } from '@/lib/group-class/live/guest-link'
import { PageMeta } from '@/lib/seo/PageMeta'

/** Une seule adresse pour tout le monde : la base dit si la personne est coach, inscrite, invitée ou de passage. */
export function LivePage({ sessionId }: { sessionId: string }) {
  const [token, setToken] = useState(
    () => guestTokenFromHash(window.location.hash) ?? readGuestToken(sessionId),
  )
  const [fromLink] = useState(() => guestTokenFromHash(window.location.hash) !== null)
  const room = useLiveRoom(sessionId, token)
  const { state } = room

  // Le jeton quitte la barre d'adresse : une capture ou un partage de l'adresse ne le donne pas.
  useEffect(() => {
    const fromHash = guestTokenFromHash(window.location.hash)
    if (!fromHash) return
    saveGuestToken(sessionId, fromHash)
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  }, [sessionId])

  function keep(next: string) {
    saveGuestToken(sessionId, next)
    setToken(next)
  }
  function forget() {
    forgetGuestToken(sessionId)
    setToken(null)
  }

  return (
    <>
      <PageMeta
        noIndex
        path={`/live/${sessionId}`}
        title={state ? `${state.session.title}, en direct` : 'Cours en direct'}
        description="Rejoins le cours en direct de ton coach."
      />
      {state ? (
        state.role === 'coach' ? (
          <CoachLive room={room} state={state} />
        ) : state.role === null ? (
          <LiveEntry state={state} onToken={keep} staleLink={fromLink} />
        ) : (
          <ParticipantLive room={room} state={state} guestToken={token} onForget={forget} />
        )
      ) : (
        <PublicClassShell
          returnTo={`/live/${sessionId}`}
          dock={
            room.error ? (
              <Button variant="pill" onClick={room.retry}>
                Réessayer
              </Button>
            ) : null
          }
        >
          {room.error instanceof GroupClassError && room.error.code === 'not_found' ? (
            <DeadEnd icon={Link2Off} title="Ce cours n’existe plus">
              Demande un nouveau lien à ton coach.
            </DeadEnd>
          ) : room.error ? (
            <DeadEnd icon={WifiOff} title="Le cours ne s’affiche pas">
              {describeClassError(room.error)}
            </DeadEnd>
          ) : (
            <ListSkeleton rows={4} label="Chargement du cours" />
          )}
        </PublicClassShell>
      )}
      <GlobalConfirmDialog />
    </>
  )
}
