import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AlertCircle, Eye, Radio } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { CARD, Notice, PersonAvatar } from '@/components/group-class/class-ui'
import { Field } from '@/components/group-class/coach/fields'
import { PublicClassShell } from '@/components/group-class/public/PublicClassShell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/design-system'
import type { LiveSnapshot } from '@/hooks/useLiveRoom'
import { useMyProfile } from '@/hooks/useProfile'
import { useNow } from '@/hooks/useNow'
import { describeClassError } from '@/lib/group-class/errors'
import { guestApi } from '@/lib/group-class/live/api'
import { capitalize, formatDay, formatTime } from '@/lib/group-class/format'
import { plural } from '@/lib/group-class/labels'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Les demandes ouvrent avec la salle d'attente. */
const REQUESTS_OPEN_MS = 15 * 60_000

/** Lien d'un live ouvert sans réservation : demander à entrer, se connecter, ou réserver. */
export function LiveEntry({
  state,
  onToken,
  staleLink = false,
}: {
  state: LiveSnapshot
  onToken: (token: string) => void
  /** Lien personnel qui ne correspond plus à rien. */
  staleLink?: boolean
}) {
  const { nhost, isAuthenticated } = useAuth()
  const { data: profile } = useMyProfile()
  const now = useNow(15_000) + state.offset
  const [name, setName] = useState<string | null>(null)
  const firstName = name ?? profile?.display_name?.trim().split(/\s+/)[0] ?? ''
  const { session } = state
  const returnTo = `/live/${session.id}`
  const coach = session.coach_name || 'le coach'
  const startsAt = Date.parse(session.starts_at)
  const started = state.started_at !== null
  const canAsk = state.guest_entry && (started || now >= startsAt - REQUESTS_OPEN_MS)

  const request = useMutation({
    mutationFn: () => guestApi.request(nhost, { sessionId: session.id, firstName }),
    onSuccess: (result) => {
      if (result.guest_token) onToken(result.guest_token)
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    request.mutate()
  }

  const minutes = state.started_at ? Math.floor((now - Date.parse(state.started_at)) / 60_000) : 0
  const bookable = !started && now < startsAt && state.share_token
  const login = isAuthenticated ? null : (
    <Button variant={canAsk ? 'ghost' : 'pill'} asChild>
      <Link to="/auth/login" search={{ returnTo }}>
        {canAsk ? 'J’ai déjà réservé' : 'Se connecter'}
      </Link>
    </Button>
  )
  const book = bookable ? (
    <Button variant={canAsk ? 'ghost' : isAuthenticated ? 'pill' : 'tonal'} asChild>
      <Link to="/cours/$token" params={{ token: state.share_token! }} search={{ seance: session.id }}>
        Réserver ma place
      </Link>
    </Button>
  ) : null

  return (
    <PublicClassShell
      returnTo={returnTo}
      dock={
        <>
          {canAsk ? (
            <Button
              variant="pill"
              type="submit"
              form="live-entry"
              disabled={request.isPending || !firstName.trim()}
            >
              {request.isPending ? 'Envoi…' : 'Demander à entrer'}
            </Button>
          ) : null}
          {login}
          {book}
        </>
      }
    >
      {staleLink ? (
        <Notice tone="warning" icon={AlertCircle} title="Ce lien personnel n’est plus valable.">
          Il a peut-être été remplacé après une annulation.
        </Notice>
      ) : null}
      <PageHeader
        eyebrow={started ? 'En direct maintenant' : 'Cours en direct'}
        title={session.title}
        description={
          started
            ? minutes > 0
              ? `Le cours a commencé il y a ${plural(minutes, 'minute')}.`
              : 'Le cours vient de commencer.'
            : `${capitalize(formatDay(session.starts_at, session.time_zone))} à ${formatTime(session.starts_at, session.time_zone)}`
        }
      />
      <div className="flex items-center gap-3">
        <PersonAvatar name={session.coach_name} />
        <div>
          <p className="text-[15px] font-bold">Avec {coach}</p>
          <p className="text-[13px] text-text2">Coach sur RCoach</p>
        </div>
      </div>
      {canAsk ? (
        <>
          <form id="live-entry" className={CARD} onSubmit={submit}>
            <Field
              id="live-name"
              label="Ton prénom"
              hint="Le coach le voit pour te faire entrer. C’est tout ce qu’on te demande."
            >
              <Input
                id="live-name"
                value={firstName}
                maxLength={40}
                autoComplete="given-name"
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
          </form>
          <Notice icon={Eye} title="Seul le coach peut te voir,">
            et seulement si tu allumes ta caméra. Les autres participants ne te voient pas.
          </Notice>
        </>
      ) : (
        <Notice icon={Radio}>
          {started || !bookable
            ? 'Ce cours est réservé aux personnes inscrites. Connecte-toi avec le compte de ta réservation, ou ouvre le lien reçu par email.'
            : 'Réserve ta place, ou connecte-toi si c’est déjà fait. Avec une réservation sans compte, ouvre le lien reçu par email.'}
        </Notice>
      )}
      {request.error ? (
        <Notice role="alert" tone="warning" icon={AlertCircle}>
          {describeClassError(request.error)}
        </Notice>
      ) : null}
    </PublicClassShell>
  )
}
