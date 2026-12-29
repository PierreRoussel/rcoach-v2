import { Check, CircleCheck, ExternalLink, Flag, Hourglass } from 'lucide-react'
import { toast } from 'sonner'

import { CARD, InfoRow } from '@/components/group-class/class-ui'
import { Button } from '@/components/ui/button'
import { useDeclareGroupClassPayment } from '@/hooks/useGroupClassBookings'
import { describeClassError } from '@/lib/group-class/errors'
import { payLabel, paymentHost } from '@/lib/group-class/payment'
import type { MyBooking } from '@/lib/group-class/types'
import { supportMailto } from '@/lib/legal/config'

/** Payer le coach avec son propre lien, puis le lui signaler. Lui seul confirme. */
export function PaymentCard({ booking }: { booking: MyBooking }) {
  const declare = useDeclareGroupClassPayment()
  return (
    <PaymentCardView
      booking={booking}
      pending={declare.isPending}
      onDeclare={(declared) =>
        declare.mutate(
          { sessionId: booking.id, declared },
          { onError: (error) => toast.error(describeClassError(error)) },
        )
      }
    />
  )
}

/** Aussi affichée à un invité sans compte, qui signale son paiement avec son lien personnel. */
export function PaymentCardView({
  booking,
  pending,
  onDeclare: setDeclared,
}: {
  booking: Pick<
    MyBooking,
    'id' | 'coach_name' | 'price_label' | 'payment_status' | 'payment_url' | 'payment_note'
  >
  pending: boolean
  onDeclare: (declared: boolean) => void
}) {
  const coach = booking.coach_name || 'Le coach'
  const host = paymentHost(booking.payment_url)

  if (booking.payment_status === 'paid') {
    return (
      <section className={CARD} aria-label="Paiement">
        <InfoRow icon={CircleCheck} title="Payé">
          {coach} a confirmé ton paiement.
        </InfoRow>
      </section>
    )
  }
  if (booking.payment_status === 'declared') {
    return (
      <section className={CARD} aria-label="Paiement">
        <InfoRow icon={Hourglass} title="Paiement signalé">
          {coach} doit encore le vérifier.
        </InfoRow>
        <Button variant="tonal" disabled={pending} onClick={() => setDeclared(false)}>
          Je n’ai pas encore payé
        </Button>
      </section>
    )
  }
  return (
    <section className={CARD} aria-labelledby="booking-payment">
      <div>
        <h2 id="booking-payment" className="text-base font-bold">
          Payer {booking.coach_name || 'le coach'}
        </h2>
        <p className="text-[13px] text-text2">
          Le paiement se fait hors de RCoach, directement avec ton coach.
        </p>
      </div>
      {booking.payment_note ? <p className="text-[15px] break-words">{booking.payment_note}</p> : null}
      {booking.payment_url && host ? (
        <div className="flex flex-col gap-1.5">
          <Button variant="pill" asChild>
            <a
              href={booking.payment_url}
              target="_blank"
              rel="noopener noreferrer"
              aria-describedby="booking-payment-host"
            >
              <ExternalLink className="size-5" aria-hidden />
              {payLabel(booking.price_label)}
            </a>
          </Button>
          <p id="booking-payment-host" className="text-center text-[13px] break-all text-text2">
            Ouvre {host}
          </p>
        </div>
      ) : null}
      <Button variant="tonal" disabled={pending} onClick={() => setDeclared(true)}>
        <Check className="size-[18px]" aria-hidden />
        J’ai payé
      </Button>
      {host ? (
        <a
          href={supportMailto(`Lien de paiement douteux : ${host}, séance ${booking.id}`)}
          className="inline-flex min-h-11 items-center gap-1.5 self-start text-[13px] font-semibold text-text2 underline underline-offset-4 outline-none focus-visible:outline-3 focus-visible:outline-focus"
        >
          <Flag className="size-3.5" aria-hidden />
          Signaler ce lien
        </a>
      ) : null}
    </section>
  )
}
