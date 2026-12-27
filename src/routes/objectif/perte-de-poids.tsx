import { createFileRoute } from '@tanstack/react-router'

import { ResolutionCampaignPage } from '@/components/marketing/resolution/ResolutionCampaignPage'
import { validateResolutionSearch } from '@/lib/marketing/resolution-campaigns'

export const Route = createFileRoute('/objectif/perte-de-poids')({
  validateSearch: validateResolutionSearch,
  component: CampaignPage,
})

function CampaignPage() {
  return <ResolutionCampaignPage slug="perte-de-poids" search={Route.useSearch()} />
}
