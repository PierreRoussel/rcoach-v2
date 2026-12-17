import type { NhostClient } from '@nhost/nhost-js'
import type { StoredSession } from '@nhost/nhost-js/session'

import { saveFile, type SaveFileOutcome } from '@/lib/device/save-file'
import { isShareCancelled } from '@/lib/social/share-friend-code'
import { buildExportFiles, exportArchiveFilename } from '@/lib/legal/data-export/build-export'
import {
  fetchMyExportData,
  type ExportProgress,
} from '@/lib/legal/data-export/fetch-export-data'
import { zipExportFiles } from '@/lib/legal/data-export/zip-export'

export type DataExportResult = {
  outcome: SaveFileOutcome | 'cancelled'
  filename: string
  workouts: number
  mealLogEntries: number
}

/** Message d'erreur affiché sous le bouton (toujours en français, suivi de « Réessayer »). */
export function dataExportErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  if (/failed to fetch|network|load failed|timeout/i.test(message)) {
    return "Connexion impossible pendant l'export. Vérifiez votre réseau puis réessayez."
  }
  if (/jwt|not authenticated|unauthorized/i.test(message)) {
    return 'Votre session a expiré. Reconnectez-vous puis réessayez.'
  }
  if (/trop de données/i.test(message)) {
    return message
  }
  return "L'export n'a pas pu être généré. Réessayez dans un instant ou contactez le support."
}

/** Lit les données, assemble JSON + CSV, compresse et remet l'archive à l'utilisateur. */
export async function runMyDataExport(input: {
  nhost: NhostClient
  user: NonNullable<StoredSession['user']>
  onProgress?: (progress: ExportProgress) => void
  now?: () => Date
}): Promise<DataExportResult> {
  const data = await fetchMyExportData(input.nhost, input.user, input.onProgress)
  const generatedAt = input.now?.() ?? new Date()
  const files = buildExportFiles(data, generatedAt)
  const bytes = await zipExportFiles(files, generatedAt)
  const filename = exportArchiveFilename(generatedAt)

  let outcome: DataExportResult['outcome']
  try {
    outcome = await saveFile({
      bytes,
      filename,
      mimeType: 'application/zip',
      shareTitle: 'Mes données RCoach',
    })
  } catch (error) {
    if (!isShareCancelled(error)) {
      throw error
    }
    outcome = 'cancelled'
  }

  return {
    outcome,
    filename,
    workouts: data.workouts.length,
    mealLogEntries: data.meal_log.length,
  }
}
