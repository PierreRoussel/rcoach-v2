import { AlertCircle, TriangleAlert } from 'lucide-react'
import { useState } from 'react'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { Notice } from '@/components/group-class/class-ui'
import { Field } from '@/components/group-class/coach/fields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useUpdateGroupClassSessions } from '@/hooks/useCoachGroupClasses'
import { describeCoachError } from '@/lib/group-class/errors'
import { formatDayShort } from '@/lib/group-class/format'
import { plural } from '@/lib/group-class/labels'
import type { CoachSessionDetail } from '@/lib/group-class/types'

const DAY_MS = 86_400_000

export function SessionCancelSheet({
  session,
  onClose,
}: {
  session: CoachSessionDetail
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [openedAt] = useState(() => Date.now())
  const update = useUpdateGroupClassSessions()
  const people = session.confirmed + session.waitlisted
  const day = formatDayShort(session.starts_at, session.time_zone)
  const soon = Date.parse(session.starts_at) - openedAt < DAY_MS

  return (
    <ClassSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Annuler la séance du ${day} ?`}
      description={
        people === 0
          ? 'Personne n’est inscrit. La séance restera visible, barrée.'
          : `${plural(people, 'personne')} ${people > 1 ? 'seront prévenues' : 'sera prévenue'} par email${
              session.waitlisted > 0
                ? ` : ${plural(session.confirmed, 'inscrit')} et ${session.waitlisted} en attente`
                : ''
            }. La séance restera visible, barrée.`
      }
    >
      <Field id="cancel-reason" label="Motif" optional>
        <Input
          id="cancel-reason"
          value={reason}
          maxLength={200}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
      {soon && people > 0 ? (
        <Notice tone="warning" icon={TriangleAlert}>
          Le cours a lieu dans moins de 24 h et un email peut être lu trop tard. Prévenez aussi votre groupe
          par votre canal habituel.
        </Notice>
      ) : null}
      {update.error ? (
        <Notice role="alert" tone="warning" icon={AlertCircle}>
          {describeCoachError(update.error)}
        </Notice>
      ) : null}
      <Button variant="pill" onClick={onClose}>
        Garder la séance
      </Button>
      <Button
        variant="tonal"
        className="text-destructive"
        disabled={update.isPending}
        onClick={() =>
          update.mutate(
            { sessionId: session.id, scope: 'one', changes: { reason: reason.trim() }, cancel: true },
            { onSuccess: onClose },
          )
        }
      >
        {update.isPending ? 'Annulation…' : people > 0 ? 'Annuler et prévenir' : 'Annuler la séance'}
      </Button>
    </ClassSheet>
  )
}
