import { createFileRoute, notFound } from '@tanstack/react-router'

import { HelpArticleLayout } from '@/components/help/HelpArticleLayout'
import { getHelpArticle } from '@/lib/help/help'

export const Route = createFileRoute('/help/coach/$slug')({
  loader: ({ params }) => {
    const article = getHelpArticle('coach', params.slug)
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
