import { createFileRoute } from '@tanstack/react-router'

import { ResolutionCampaignPage } from '@/components/marketing/resolution/ResolutionCampaignPage'
import { validateResolutionSearch } from '@/lib/marketing/resolution-campaigns'

export const Route = createFileRoute('/objectif/reprise')({
  validateSearch: validateResolutionSearch,
  component: CampaignPage,
})

function CampaignPage() {
  return <ResolutionCampaignPage slug="reprise" search={Route.useSearch()} />
}
