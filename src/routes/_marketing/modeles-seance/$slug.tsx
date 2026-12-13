import { createFileRoute, notFound } from '@tanstack/react-router'

import { SessionTemplateDetailMarketingView } from '@/components/marketing/SessionTemplatesMarketingView'
import { resolveCatalogSeoPage } from '@/lib/catalog/resolve-catalog-seo-page'

export const Route = createFileRoute('/_marketing/modeles-seance/$slug')({
  loader: async ({ params }) => {
    const page = await resolveCatalogSeoPage(params.slug)
    if (!page) {
      throw notFound()
    }
    return page
  },
  component: ModelesSeanceDetailPage,
})

function ModelesSeanceDetailPage() {
  const page = Route.useLoaderData()
  return <SessionTemplateDetailMarketingView page={page} />
}