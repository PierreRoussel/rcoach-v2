import { FileDown } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import type { CoachPrescription } from '@/lib/coach/prescription-types'
import { buildSessionPdfFilename } from '@/lib/coach/session-pdf-layout'
import { resolveCoachIllustrationDataUrl } from '@/lib/coach/session-pdf-images'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { describeActionError } from '@/lib/ui/query-error'

type CoachSessionExportPanelProps = {
  prescription: CoachPrescription
}

export function CoachSessionExportPanel({
  prescription,
}: CoachSessionExportPanelProps) {
  const { nhost } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  async function handleExport() {
    setError(null)
    setExporting(true)
    try {
      const { downloadCoachSessionPdf } = await import('@/lib/coach/session-pdf')
      await downloadCoachSessionPdf(
        prescription,
        (fileId) => resolveCoachIllustrationDataUrl(nhost, fileId),
        buildSessionPdfFilename(prescription),
      )
    } catch (exportError) {
      setError(
        describeActionError(exportError, 'Export PDF impossible.'),
      )
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="tonal"
        className="w-full sm:w-auto"
        disabled={exporting}
        onClick={() => void handleExport()}
      >
        <FileDown className="size-4" />
        Exporter PDF
      </Button>
      {error ? <FeedbackMessage variant="error">{error}</FeedbackMessage> : null}
    </div>
  )
}