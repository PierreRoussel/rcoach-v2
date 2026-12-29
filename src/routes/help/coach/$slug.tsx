import { createFileRoute, notFound } from '@tanstack/react-router'

import { HelpArticleLayout } from '@/components/help/HelpArticleLayout'
import { loadHelpArticle } from '@/lib/help/help'

export const Route = createFileRoute('/help/coach/$slug')({
  loader: async ({ params }) => {
    const article = await loadHelpArticle('coach', params.slug)
    if (!article) {
      throw notFound()
    }
    return article
  },
  component: HelpCoachArticlePage,
})

function HelpCoachArticlePage() {
  const article = Route.useLoaderData()
  return <HelpArticleLayout article={article} />
}
