import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'

import { PaymentCardView } from '@/components/group-class/PaymentCard'
import type { LiveRoom, LiveSnapshot } from '@/hooks/useLiveRoom'
import { describeClassError } from '@/lib/group-class/errors'
import { hidesClassPayment } from '@/lib/group-class/payment'

/** Payer le coach depuis le live, avec ou sans compte. Absent de l'app Android pour un cours à plusieurs. */
export function ParticipantPayment({ room, state }: { room: LiveRoom; state: LiveSnapshot }) {
  const { me, session } = state
  const declare = useMutation({
    mutationFn: (declared: boolean) => room.act({ action: 'declare_payment', input: { declared } }),
    onError: (error) => toast.error(describeClassError(error)),
  })
  if (
    !me?.payment_tracked ||
    me.booking_status !== 'confirmed' ||
    hidesClassPayment({ online: true, capacity: session.capacity })
  ) {
    return null
  }
  return (
    <PaymentCardView
      booking={{ ...me, id: session.id, coach_name: session.coach_name }}
      pending={declare.isPending}
      onDeclare={(declared) => declare.mutate(declared)}
    />
  )
}
