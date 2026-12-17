import type { Zippable } from 'fflate'

import type { ExportFile } from '@/lib/legal/data-export/build-export'

/**
 * Archive ZIP des fichiers d'export. `fflate` (~8 ko) est chargé à la demande :
 * il ne pèse pas sur le bundle initial.
 */
export async function zipExportFiles(files: readonly ExportFile[], modifiedAt: Date) {
  const { strToU8, zipSync } = await import('fflate')
  const entries: Zippable = {}
  for (const file of files) {
    entries[file.path] = [strToU8(file.content), { mtime: modifiedAt }]
  }
  return zipSync(entries, { level: 6 })
}
