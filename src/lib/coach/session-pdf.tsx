import { pdf } from '@react-pdf/renderer'

import type { CoachPrescription } from '@/lib/coach/prescription-types'
import { SessionPdfDocument } from '@/lib/coach/session-pdf-document'
import { downloadBlob } from '@/lib/device/save-file'

export type SessionPdfImageResolver = (
  fileId: string,
) => Promise<string | null>

export async function downloadCoachSessionPdf(
  prescription: CoachPrescription,
  resolveImage: SessionPdfImageResolver,
  filename: string,
) {
  const imageUrlsByFileId: Record<string, string> = {}

  for (const line of prescription.coach_prescription_exercises) {
    const fileId = line.illustration_file_id
    if (!fileId || imageUrlsByFileId[fileId]) {
      continue
    }
    try {
      const dataUrl = await resolveImage(fileId)
      if (dataUrl) {
        imageUrlsByFileId[fileId] = dataUrl
      }
    } catch {
      // PDF sans image plutôt qu’erreur bloquante
    }
  }

  const blob = await pdf(
    <SessionPdfDocument
      prescription={prescription}
      imageUrlsByFileId={imageUrlsByFileId}
    />,
  ).toBlob()

  downloadBlob(blob, filename)
}