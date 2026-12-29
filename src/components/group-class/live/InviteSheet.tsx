import { Copy } from 'lucide-react'
import { useState } from 'react'

import { ClassSheet } from '@/components/group-class/ClassSheet'
import { SwitchRow } from '@/components/group-class/class-ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { LiveSnapshot } from '@/hooks/useLiveRoom'
import { liveUrl, shortUrl } from '@/lib/group-class/urls'

export function InviteSheet({
  state,
  pending,
  onArrivals,
  onClose,
}: {
  state: LiveSnapshot
  pending: boolean
  onArrivals: (open: boolean) => void
  onClose: () => void
}) {
  const [copied, setCopied] = useState<boolean | null>(null)
  const url = liveUrl(state.session.id)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <ClassSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Inviter pendant le cours"
      description={
        state.guest_entry
          ? 'Avec ce lien, on tape son prénom et on attend. Vous décidez de faire entrer, sans compte à créer.'
          : 'L’entrée sans compte est fermée pour ce cours : ce lien sert aux personnes déjà inscrites.'
      }
    >
      <Input
        readOnly
        aria-label="Lien du live"
        value={shortUrl(url)}
        onFocus={(event) => event.target.select()}
      />
      <Button variant="pill" onClick={() => void copy()}>
        <Copy className="size-5" aria-hidden />
        {copied ? 'Lien copié' : 'Copier le lien'}
      </Button>
      <p role="status" className="sr-only">
        {copied ? 'Lien copié.' : ''}
      </p>
      {copied === false ? <p className="text-[13px] text-text2">Sélectionnez le lien pour le copier.</p> : null}
      {state.guest_entry ? (
        <SwitchRow
          id="live-arrivals"
          label="Accepter de nouvelles arrivées"
          hint="Coupez pour ne plus être dérangé. Les inscrits entrent toujours."
          checked={state.arrivals_open ?? true}
          disabled={pending}
          onChange={onArrivals}
        />
      ) : null}
      <Button variant="tonal" onClick={onClose}>
        Fermer
      </Button>
    </ClassSheet>
  )
}
