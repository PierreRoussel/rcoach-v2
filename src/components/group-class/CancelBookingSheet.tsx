import { AlertCircle, Clock, Info } from 'lucide-react'
import { useState } from 'react'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { Notice } from '@/components/group-class/class-ui'
import { Button } from '@/components/ui/button'
import { useCancelGroupClassBooking } from '@/hooks/useGroupClassBookings'
import { isLateCancel, isPromotionFrozen } from '@/lib/group-class/booking'
import { describeClassError } from '@/lib/group-class/errors'
import { formatDay, formatTime } from '@/lib/group-class/format'
import type { MyBooking } from '@/lib/group-class/types'

export function CancelBookingSheet({
  booking,
  onClose,
  onCancelled,
}: {
  booking: MyBooking
  onClose: () => void
  onCancelled: () => void
}) {
  const [now] = useState(() => Date.now())
  const cancel = useCancelGroupClassBooking()
  const waiting = booking.my_status === 'waitlisted'
  const late = isLateCancel(booking, now)
  const limit = `${formatDay(booking.free_cancel_until, booking.time_zone)} à ${formatTime(booking.free_cancel_until, booking.time_zone)}`
  const slot = `${booking.title}, ${formatDay(booking.starts_at, booking.time_zone)} à ${formatTime(booking.starts_at, booking.time_zone)}.`
  const next =
    booking.waitlisted > 0 && !isPromotionFrozen(booking, now)
      ? 'Ta place ira à la première personne en attente.'
      : 'Ta place sera proposée aux autres.'

  return (
    <ClassSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={
        waiting ? 'Quitter la liste d’attente ?' : late ? 'Annuler si près du cours ?' : 'Annuler ta réservation ?'
      }
      description={waiting ? `${slot} Tu perdras ton rang.` : `${slot} ${next}`}
    >
      {waiting ? null : late ? (
        <Notice tone="warning" icon={Info} title="Annulation tardive, visible par le coach.">
          La limite était {limit}. C’est une information, il n’y a pas de sanction.
        </Notice>
      ) : (
        <Notice tone="success" icon={Clock}>
          Tu annules à temps : la limite est {limit}.
        </Notice>
      )}
      {cancel.error ? (
        <Notice role="alert" tone="warning" icon={AlertCircle}>
          {describeClassError(cancel.error)}
        </Notice>
      ) : null}
      <Button variant="pill" onClick={onClose}>
        {waiting ? 'Garder mon rang' : 'Garder ma place'}
      </Button>
      <Button
        variant="tonal"
        className="text-destructive"
        disabled={cancel.isPending}
        onClick={() => cancel.mutate(booking.id, { onSuccess: onCancelled })}
      >
        {cancel.isPending
          ? 'Annulation…'
          : waiting
            ? 'Quitter la liste d’attente'
            : late
              ? 'Annuler quand même'
              : 'Annuler ma réservation'}
      </Button>
    </ClassSheet>
  )
}
