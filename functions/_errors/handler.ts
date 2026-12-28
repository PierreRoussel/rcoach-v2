import { createHash } from 'node:crypto'

import {
  clientErrorGroupingKey,
  parseClientErrorReport,
  type ClientErrorReport,
} from '../../src/lib/monitoring/client-error.ts'

export type ClientErrorRecord = ClientErrorReport & { fingerprint: string }

/** Nettoie de nouveau (l'appelant n'est pas authentifié) et calcule l'empreinte de regroupement. */
export function buildClientErrorRecord(body: unknown): ClientErrorRecord | null {
  const report = parseClientErrorReport(body)
  if (!report) return null
  const fingerprint = createHash('sha256').update(clientErrorGroupingKey(report)).digest('hex').slice(0, 32)
  return { ...report, fingerprint }
}
