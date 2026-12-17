import { createFileRoute, notFound } from '@tanstack/react-router'

import { HelpArticleLayout } from '@/components/help/HelpArticleLayout'
import { getHelpArticle } from '@/lib/help/help'

export const Route = createFileRoute('/help/athlete/$slug')({
  loader: ({ params }) => {
    const article = getHelpArticle('athlete', params.slug)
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
