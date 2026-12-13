import { createFileRoute } from '@tanstack/react-router'

import { SessionTemplatesIndexMarketingView } from '@/components/marketing/SessionTemplatesMarketingView'
import { listCatalogSeoIndexItems } from '@/lib/catalog/resolve-catalog-seo-page'

export const Route = createFileRoute('/_marketing/modeles-seance/')({
  loader: () => listCatalogSeoIndexItems(),
  component: ModelesSeanceIndexPage,
})

function ModelesSeanceIndexPage() {
  const templates = Route.useLoaderData()
  return <SessionTemplatesIndexMarketingView templates={templates} />
}