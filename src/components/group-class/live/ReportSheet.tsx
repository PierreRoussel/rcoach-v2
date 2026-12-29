import { useState } from 'react'
import { toast } from 'sonner'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { ClassSelect, Field } from '@/components/group-class/coach/fields'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { LiveRoom } from '@/hooks/useLiveRoom'
import { describeClassError, describeCoachError } from '@/lib/group-class/errors'
import type { ReportReason } from '@/lib/group-class/live/types'

export const REPORT_REASONS: Record<ReportReason, string> = {
  behaviour: 'Comportement ou propos déplacés',
  image: 'Image choquante, ou capture sans accord',
  fraud: 'Arnaque ou paiement douteux',
  other: 'Autre chose',
}

/** Le motif arrive dans l'administration de RCoach. L'autre personne n'en sait rien. */
export function ReportSheet({
  room,
  person,
  onClose,
}: {
  room: LiveRoom
  /** Participant visé par le coach. Absent : un participant signale le coach. */
  person?: { booking_id: string; name: string }
  onClose: () => void
}) {
  const coach = person !== undefined
  const [reason, setReason] = useState<ReportReason>('behaviour')
  const [details, setDetails] = useState('')
  const [sending, setSending] = useState(false)

  async function send() {
    setSending(true)
    try {
      await room.act({ action: 'report', input: { reason, details, booking_id: person?.booking_id } })
      toast.success(coach ? 'Signalement envoyé à l’équipe RCoach.' : 'Merci, l’équipe RCoach va regarder.')
      onClose()
    } catch (error) {
      toast.error(coach ? describeCoachError(error) : describeClassError(error))
      setSending(false)
    }
  }

  return (
    <ClassSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={coach ? `Signaler ${person.name}` : 'Signaler un problème'}
      description={
        coach
          ? 'Seule l’équipe RCoach le lit. La personne n’est pas prévenue.'
          : 'Seule l’équipe RCoach le lit. Le coach n’est pas prévenu.'
      }
    >
      <Field id="report-reason" label="Motif">
        <ClassSelect
          id="report-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value as ReportReason)}
        >
          {(Object.keys(REPORT_REASONS) as ReportReason[]).map((key) => (
            <option key={key} value={key}>
              {REPORT_REASONS[key]}
            </option>
          ))}
        </ClassSelect>
      </Field>
      <Field id="report-details" label="Ce qui s’est passé" optional>
        <Textarea
          id="report-details"
          value={details}
          maxLength={500}
          onChange={(event) => setDetails(event.target.value)}
        />
      </Field>
      <Button variant="pill" disabled={sending} onClick={() => void send()}>
        {sending ? 'Envoi…' : 'Envoyer le signalement'}
      </Button>
      <Button variant="tonal" onClick={onClose}>
        Annuler
      </Button>
    </ClassSheet>
  )
}
