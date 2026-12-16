import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { SessionImportFlow } from '@/components/session-import/SessionImportFlow'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/app/sessions/import')({
  component: SessionImportPage,
})

function SessionImportPage() {
  const navigate = useNavigate()

  return (
    <SessionImportFlow
      backLink={
        <Button variant="soft" size="sm" asChild>
          <Link to="/app/sessions">
            <ArrowLeft className="size-4" />
            Séances
          </Link>
        </Button>
      }
      onSaved={async (templateId) => {
        await navigate({ to: '/app/sessions/$templateId', params: { templateId } })
      }}
    />
  )
}
