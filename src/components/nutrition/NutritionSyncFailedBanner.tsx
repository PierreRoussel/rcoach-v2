import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  discardFailedNutritionSync,
  resetFailedNutritionSync,
} from '@/lib/graphql/nutrition-sync-queue'
import { requestConfirm } from '@/lib/ui/confirm-store'

type NutritionSyncFailedBannerProps = {
  count: number
  userId: string | null
  isOnline: boolean
  /** Relance la synchronisation (rejeu de la file + rafraîchissement du journal). */
  onSync: () => Promise<void>
}

function nutritionSyncFailedLabel(count: number) {
  return count > 1
    ? `${count} modifications du journal ont été refusées par le serveur et ne sont pas enregistrées.`
    : 'Une modification du journal a été refusée par le serveur et n’est pas enregistrée.'
}

/**
 * Mutations nutrition en échec définitif : gardées sur l'appareil (plus de perte
 * silencieuse) jusqu'à ce que l'utilisateur les réessaie ou les ignore.
 */
export function NutritionSyncFailedBanner({ count, userId, isOnline, onSync }: NutritionSyncFailedBannerProps) {
  const [busy, setBusy] = useState(false)

  async function retry() {
    setBusy(true)
    try {
      await resetFailedNutritionSync(userId)
      await onSync()
    } finally {
      setBusy(false)
    }
  }

  async function discard() {
    const confirmed = await requestConfirm({
      title: 'Ignorer ces modifications ?',
      description:
        count > 1
          ? `Les ${count} modifications refusées seront retirées de l’appareil. Vérifiez ensuite votre journal.`
          : 'La modification refusée sera retirée de l’appareil. Vérifiez ensuite votre journal.',
      confirmLabel: 'Ignorer',
      cancelLabel: 'Garder',
      destructive: true,
    })
    if (!confirmed) return
    setBusy(true)
    try {
      await discardFailedNutritionSync(userId)
      await onSync()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      role="alert"
      className="space-y-3 rounded-[20px] bg-surface px-4 py-3 text-xs text-text2"
      data-testid="nutrition-sync-failed"
    >
      <p>{nutritionSyncFailedLabel(count)}</p>
      <div className="flex flex-wrap gap-2">
        {isOnline ? (
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => void retry()}>
            Réessayer
          </Button>
        ) : null}
        <Button type="button" variant="soft" size="sm" disabled={busy} onClick={() => void discard()}>
          Ignorer
        </Button>
      </div>
    </div>
  )
}
