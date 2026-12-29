import { useState } from 'react'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { Field } from '@/components/group-class/coach/fields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { LiveRoom } from '@/hooks/useLiveRoom'
import { onlineUrlError } from '@/lib/group-class/class-form'
import { fieldErrorProps } from '@/lib/ui/field-error'

/** Panne ou plafond : un lien externe remplace le live, y compris après le début. */
export function FallbackSheet({
  room,
  onClose,
  onError,
}: {
  room: LiveRoom
  onClose: () => void
  onError: (error: unknown) => void
}) {
  const [url, setUrl] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [sending, setSending] = useState(false)
  const error = submitted ? (onlineUrlError(url) ?? undefined) : undefined

  async function send() {
    setSubmitted(true)
    if (onlineUrlError(url)) return
    setSending(true)
    try {
      await room.act({ action: 'fallback', input: { url: url.trim() } })
      onClose()
    } catch (failure) {
      onError(failure)
      setSending(false)
    }
  }

  return (
    <ClassSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Continuer avec un autre lien"
      description="Collez un lien Zoom ou Meet. Tout le monde le reçoit sur son écran, invités compris. Le live de cette séance se ferme et les présences restent à noter à la main."
    >
      <Field id="fallback-url" label="Lien de secours" error={error}>
        <Input
          id="fallback-url"
          type="url"
          inputMode="url"
          placeholder="https://"
          maxLength={500}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          {...fieldErrorProps('fallback-url', error)}
        />
      </Field>
      <Button variant="pill" disabled={sending} onClick={() => void send()}>
        {sending ? 'Envoi…' : 'Envoyer à tous'}
      </Button>
      <Button variant="tonal" onClick={onClose}>
        Garder le live
      </Button>
    </ClassSheet>
  )
}
