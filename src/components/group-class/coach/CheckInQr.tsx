import * as DialogPrimitive from '@radix-ui/react-dialog'
import { RefreshCw, X } from 'lucide-react'
import { useMemo } from 'react'
import { toast } from 'sonner'
import { renderSVG } from 'uqr'

import { Button } from '@/components/ui/button'
import { useRotateCheckIn } from '@/hooks/useCoachGroupClasses'
import { CHECK_IN_OPENS_MS } from '@/lib/group-class/booking'
import { describeCoachError } from '@/lib/group-class/errors'
import { formatTime } from '@/lib/group-class/format'
import { slotDay } from '@/lib/group-class/labels'
import type { CoachSessionDetail } from '@/lib/group-class/types'
import { checkInUrl } from '@/lib/group-class/urls'
import { requestConfirm } from '@/lib/ui/confirm-store'

/** Plein écran, à tendre aux personnes venues sans réserver. */
export function CheckInQr({ session, onClose }: { session: CoachSessionDetail; onClose: () => void }) {
  const rotate = useRotateCheckIn()
  // Noir sur blanc dans les deux thèmes : un QR inversé n'est pas lu par tous les téléphones.
  const image = useMemo(
    () => `data:image/svg+xml,${encodeURIComponent(renderSVG(checkInUrl(session.check_in_token), { border: 3 }))}`,
    [session.check_in_token],
  )
  const opens = new Date(Date.parse(session.starts_at) - CHECK_IN_OPENS_MS).toISOString()

  async function renew() {
    const confirmed = await requestConfirm({
      title: 'Renouveler le QR code ?',
      description: 'L’ancien cesse de marcher tout de suite. Utile si quelqu’un l’a pris en photo.',
      confirmLabel: 'Renouveler',
    })
    if (!confirmed) return
    rotate.mutate(session.id, {
      onSuccess: () => toast.success('QR code renouvelé.'),
      onError: (error) => toast.error(describeCoachError(error)),
    })
  }

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none">
          <DialogPrimitive.Close asChild>
            <Button variant="ghost" size="icon" className="self-end" aria-label="Fermer">
              <X className="size-5" aria-hidden />
            </Button>
          </DialogPrimitive.Close>
          <div className="m-auto flex w-full max-w-[440px] flex-col items-center gap-5 py-4 text-center">
            <div>
              <p className="text-xs font-bold tracking-[0.12em] text-brand-accent uppercase">
                Venu sans réserver ?
              </p>
              <DialogPrimitive.Title className="mt-1.5 text-[28px] leading-[1.15] font-bold">
                Scannez pour être présent
              </DialogPrimitive.Title>
            </div>
            <img src={image} alt="QR code d’arrivée" className="aspect-square w-full rounded-[20px]" />
            <div>
              <p className="text-[15px] font-bold">{session.title}</p>
              <DialogPrimitive.Description className="text-sm text-text2">
                {slotDay(session, { year: false })}, {formatTime(session.starts_at, session.time_zone)}. Valable de{' '}
                {formatTime(opens, session.time_zone)} à {formatTime(session.ends_at, session.time_zone)}.
              </DialogPrimitive.Description>
            </div>
          </div>
          <Button
            variant="ghost"
            className="mx-auto w-full max-w-[440px] bg-surface font-semibold"
            disabled={rotate.isPending}
            onClick={() => void renew()}
          >
            <RefreshCw className="size-[18px]" aria-hidden />
            Renouveler le QR code
          </Button>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
