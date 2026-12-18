import { createFileRoute } from '@tanstack/react-router'

import { LegalDocumentLayout } from '@/components/legal/LegalDocumentLayout'
import { healthConnectDocument } from '@/content/legal/health-connect'
import { LEGAL_PATHS } from '@/lib/legal/config'

export const Route = createFileRoute('/legal/health-connect')({
  component: HealthConnectLegalPage,
})

function HealthConnectLegalPage() {
  return <LegalDocumentLayout document={healthConnectDocument} path={LEGAL_PATHS.healthConnect} />
}
