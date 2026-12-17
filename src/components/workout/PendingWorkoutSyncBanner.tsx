import { useQueryClient } from '@tanstack/react-query'
import { CloudOff, Download, RotateCw, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { db } from '@/lib/db/dexie'
import { usePendingWorkoutSync } from '@/hooks/usePendingWorkoutSync'
import { discardWorkoutSyncItem, retryFailedWorkoutSync } from '@/lib/graphql/sync-queue'
import { useAuth } from '@/lib/nhost/AuthProvider'

/**
 * RS-P1-03 : visibilité de la file hors ligne des séances.
 * « N séance(s) en attente d'envoi » + écran de récupération pour les échecs
 * (réessayer / exporter / supprimer).
 */
export function PendingWorkoutSyncBanner() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  const { data } = usePendingWorkoutSync()
  const [busyId, setBusyId] = useState<number | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

  if (!data || (data.pending === 0 && data.failed.length === 0)) return null

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['workout-sync-pending'] })
    await queryClient.invalidateQueries({ queryKey: ['workouts'] })
  }

  async function retry(id: number) {
    setBusyId(id)
    try {
      await retryFailedWorkoutSync(nhost, id)
    } finally {
      setBusyId(null)
      await refresh()
    }
  }

  async function exportItem(id: number) {
    const item = await db.syncQueue.get(id)
    if (!item) return
    const blob = new Blob([item.payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `seance-${item.createdAt.slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function discard(id: number) {
    setConfirmDeleteId(null)
    await discardWorkoutSyncItem(id)
    await refresh()
  }

  return (
    <div className="mb-4 space-y-2" data-testid="pending-workout-sync">
      {data.pending > 0 ? (
        <p className="flex items-center gap-2 rounded-xl border border-border bg-muted px-3 py-2 text-sm">
          <CloudOff className="size-4 shrink-0" />
          {data.pending === 1
            ? '1 séance en attente d’envoi : elle partira au retour du réseau.'
            : `${data.pending} séances en attente d’envoi : elles partiront au retour du réseau.`}
        </p>
      ) : null}
      {data.failed.map((item) => (
        <div
          key={item.id}
          className="space-y-2 rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm"
          data-testid="failed-workout-sync"
        >
          <p className="font-medium">
            « {item.title} » n’a pas pu être envoyée.
          </p>
          {item.lastError ? (
            <p className="text-xs text-muted-foreground">{item.lastError}</p>
          ) : null}
          {confirmDeleteId === item.id ? (
            <div className="flex flex-wrap items-center gap-2">
              <span>Supprimer définitivement cette séance ?</span>
              <Button size="sm" variant="destructive" onClick={() => void discard(item.id)}>
                Supprimer
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                Annuler
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busyId === item.id} onClick={() => void retry(item.id)}>
                <RotateCw className="size-4" /> Réessayer
              </Button>
              <Button size="sm" variant="outline" onClick={() => void exportItem(item.id)}>
                <Download className="size-4" /> Exporter
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(item.id)}>
                <Trash2 className="size-4" /> Supprimer
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
