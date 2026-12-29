import { createFileRoute, notFound } from '@tanstack/react-router'

import { HelpArticleLayout } from '@/components/help/HelpArticleLayout'
import { loadHelpArticle } from '@/lib/help/help'

export const Route = createFileRoute('/help/athlete/$slug')({
  loader: async ({ params }) => {
    const article = await loadHelpArticle('athlete', params.slug)
    if (!article) {
      throw notFound()
    }
    return article
  },
  component: HelpAthleteArticlePage,
})

function HelpAthleteArticlePage() {
  const article = Route.useLoaderData()
  return <HelpArticleLayout article={article} />
}
