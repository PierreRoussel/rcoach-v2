import { useForcedAccent } from '@/design-system'
import { ResolutionFunnel } from '@/components/marketing/resolution/ResolutionFunnel'
import {
  getResolutionCampaign,
  type ResolutionCampaignSlug,
} from '@/lib/marketing/resolution-campaigns'
import { PageMeta } from '@/lib/seo/PageMeta'

type ResolutionCampaignPageProps = {
  slug: ResolutionCampaignSlug
  search: Record<string, string | number>
}

export function ResolutionCampaignPage({ slug, search }: ResolutionCampaignPageProps) {
  const campaign = getResolutionCampaign(slug)
  useForcedAccent(campaign.accent)

  return (
    <>
      <PageMeta title={campaign.metaTitle} description={campaign.metaDescription} path={campaign.path} />
      <ResolutionFunnel key={slug} campaign={campaign} search={search} />
    </>
  )
}
