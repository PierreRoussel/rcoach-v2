import { createFileRoute, notFound } from '@tanstack/react-router'

import { BlogArticleLayout } from '@/components/marketing/BlogArticleLayout'
import { loadBlogPostBySlug } from '@/lib/seo/blog'

export const Route = createFileRoute('/_marketing/blog/$slug')({
  loader: async ({ params }) => {
    const post = await loadBlogPostBySlug(params.slug)
    if (!post) {
      throw notFound()
    }
    return post
  },
  component: BlogArticlePage,
})

function BlogArticlePage() {
  const post = Route.useLoaderData()
  const { Content } = post

  return <BlogArticleLayout post={post} Content={Content} />
}
