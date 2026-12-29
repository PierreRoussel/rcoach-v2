import { useMutation } from '@tanstack/react-query'
import { DoorOpen, UserCheck } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import type { LiveRoom, LiveSnapshot } from '@/hooks/useLiveRoom'
import { describeCoachError } from '@/lib/group-class/errors'
import { plural } from '@/lib/group-class/labels'
import { cn } from '@/lib/utils'

/** Une demande à la fois, la plus ancienne d'abord : le cours n'est jamais couvert. */
export function EntryRequests({
  room,
  state,
  className,
}: {
  room: LiveRoom
  state: LiveSnapshot
  className?: string
}) {
  const answer = useMutation({
    mutationFn: ({ admit, id }: { admit: boolean; id: string }) =>
      room.act({ action: admit ? 'admit' : 'refuse', input: { guest_id: id } }),
    onError: (error) => toast.error(describeCoachError(error)),
  })
  const [request, ...others] = state.requests ?? []
  if (!request) return null
  const free = Math.max(0, state.session.capacity - (state.people?.length ?? 0))
  return (
    <section role="status" aria-label="Demande d’entrée" className={cn('flex flex-col gap-3 rounded-[20px] bg-surface p-4', className)}>
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface2 text-accent-ui">
          <DoorOpen className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 text-[13px] text-text2">
          <p className="text-[15px] font-bold break-words text-foreground">{request.name} demande à entrer</p>
          <p>
            Sans compte ni réservation.{' '}
            {free > 0 ? `Il reste ${plural(free, 'place')}.` : 'Le cours est complet.'}
            {others.length > 0 ? ` ${plural(others.length, 'autre demande', 'autres demandes')}.` : ''}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Button
          variant="tonal"
          size="sm"
          disabled={answer.isPending}
          onClick={() => answer.mutate({ admit: false, id: request.guest_id })}
        >
          Refuser
        </Button>
        <Button
          size="sm"
          disabled={answer.isPending || free === 0}
          onClick={() => answer.mutate({ admit: true, id: request.guest_id })}
        >
          <UserCheck className="size-4" aria-hidden />
          Faire entrer
        </Button>
      </div>
    </section>
  )
}
