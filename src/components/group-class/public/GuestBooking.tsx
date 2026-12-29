import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AlertCircle, CalendarCheck, Check, Mail, Radio } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { CARD, InfoRow, Notice, StatusHero } from '@/components/group-class/class-ui'
import { Field } from '@/components/group-class/coach/fields'
import { PublicClassShell } from '@/components/group-class/public/PublicClassShell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LIVE_OPENS_MS, startOf } from '@/lib/group-class/booking'
import { describeClassError } from '@/lib/group-class/errors'
import { formatTime } from '@/lib/group-class/format'
import { slotDay, slotHours } from '@/lib/group-class/labels'
import { guestApi } from '@/lib/group-class/live/api'
import { saveGuestToken } from '@/lib/group-class/live/guest-link'
import type { OpenGroupClass, PublicSession } from '@/lib/group-class/types'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** `already` : cette adresse a déjà une place, son lien repart par email et n'est jamais montré ici. */
export type GuestBooked = { session: PublicSession; email: string; already: boolean }

/** Réserver un live avec un prénom et un email, sans créer de compte. */
export function GuestBookingSheet({
  token,
  session,
  coachName,
  onAccount,
  onClose,
  onBooked,
}: {
  token: string
  session: PublicSession
  coachName: string
  onAccount: () => void
  onClose: () => void
  onBooked: (booked: GuestBooked) => void
}) {
  const { nhost } = useAuth()
  const [firstName, setFirstName] = useState('')
  const [email, setEmail] = useState('')
  const book = useMutation({
    mutationFn: () => guestApi.book(nhost, { sessionId: session.id, shareToken: token, firstName, email }),
    onSuccess: (result) => {
      if (result.guest_token) saveGuestToken(session.id, result.guest_token)
      onBooked({ session, email: email.trim(), already: result.status === 'already' })
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    book.mutate()
  }

  return (
    <ClassSheet open onOpenChange={(open) => !open && onClose()} title="Réserver ta place">
      <form className="flex flex-col gap-3.5" onSubmit={submit}>
        <Field id="guest-name" label="Prénom" hint={`Seul ton coach, ${coachName}, le voit.`}>
          <Input
            id="guest-name"
            required
            value={firstName}
            maxLength={40}
            autoComplete="given-name"
            onChange={(event) => setFirstName(event.target.value)}
          />
        </Field>
        <Field
          id="guest-email"
          label="Email"
          hint="Pour recevoir ton lien d’accès et les changements du cours."
        >
          <Input
            id="guest-email"
            type="email"
            required
            value={email}
            maxLength={254}
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        {book.error ? (
          <Notice role="alert" tone="warning" icon={AlertCircle}>
            {describeClassError(book.error)}
          </Notice>
        ) : null}
        <Button variant="pill" type="submit" disabled={book.isPending || !firstName.trim() || !email.trim()}>
          {book.isPending ? 'Réservation…' : 'Réserver sans compte'}
        </Button>
      </form>
      <Button variant="tonal" onClick={onAccount}>
        J’ai un compte RCoach
      </Button>
      <p className="text-[13px] text-text2">Ton prénom et ton email sont effacés 30 jours après le cours.</p>
    </ClassSheet>
  )
}

export function GuestDone({
  groupClass,
  booked: { session, email, already },
  returnTo,
}: {
  groupClass: OpenGroupClass
  booked: GuestBooked
  returnTo: string
}) {
  const opens = formatTime(new Date(startOf(session) - LIVE_OPENS_MS).toISOString(), session.time_zone)
  return (
    <PublicClassShell
      returnTo={returnTo}
      dock={
        already ? null : (
          <Button variant="pill" asChild>
            <Link to="/live/$sessionId" params={{ sessionId: session.id }}>
              Voir ma réservation
            </Link>
          </Button>
        )
      }
    >
      <StatusHero icon={already ? Mail : Check} title={already ? 'Regarde tes emails' : 'Ta place est réservée'}>
        {already
          ? `Une place est déjà prise avec ${email}. Ton lien personnel repart à cette adresse.`
          : `Ton lien personnel part à ${email}. Il ouvre le cours, sans mot de passe.`}
      </StatusHero>
      <section className={CARD}>
        <p className="text-base font-bold">
          {groupClass.title}, avec {groupClass.coach_name}
        </p>
        <InfoRow icon={CalendarCheck} title={slotDay(session)}>
          {slotHours(session)}
        </InfoRow>
        <InfoRow icon={Radio} title={`Entrée à partir de ${opens}`}>
          Sur téléphone, tablette ou ordinateur
        </InfoRow>
      </section>
      {already ? null : (
        <Notice icon={Mail}>L’email contient aussi le fichier pour ton agenda. Pense à regarder les indésirables.</Notice>
      )}
    </PublicClassShell>
  )
}
