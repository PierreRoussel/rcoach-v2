import { createFileRoute } from '@tanstack/react-router'

import { BlogCard } from '@/components/marketing/BlogCard'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { MarketingHero } from '@/components/marketing/MarketingHero'
import { BLOG_INDEX_PAGE } from '@/content/marketing/pages'
import { PageMeta } from '@/lib/seo/PageMeta'
import { getBlogPostSummaries } from '@/lib/seo/blog'
import { groupBlogPostsBySection } from '@/lib/seo/blog-sections'
import { blogIndexItemListJsonLd, organizationJsonLd } from '@/lib/seo/json-ld'

export const Route = createFileRoute('/_marketing/blog/')({
  component: BlogIndexPage,
  loader: () => getBlogPostSummaries(),
})

function BlogIndexPage() {
  const posts = Route.useLoaderData()
  const sections = groupBlogPostsBySection(posts)

  return (
    <>
      <PageMeta
        title={BLOG_INDEX_PAGE.title}
        description={BLOG_INDEX_PAGE.metaDescription}
        path={BLOG_INDEX_PAGE.path}
      />
      <JsonLdScript data={[organizationJsonLd(), blogIndexItemListJsonLd(posts)]} />

      <MarketingHero
        eyebrow={BLOG_INDEX_PAGE.eyebrow}
        headline={BLOG_INDEX_PAGE.headline}
        description={BLOG_INDEX_PAGE.description}
        showMockups={false}
        secondaryCtaLabel=""
      />

      <nav aria-label="Thèmes du blog" className="mx-auto max-w-6xl px-5">
        <ul className="flex flex-wrap gap-2">
          {sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="inline-flex min-h-11 items-center rounded-full bg-surface2 px-4 text-sm font-semibold text-foreground"
              >
                {section.title}
                <span className="ml-2 tabular-nums text-text3">{section.posts.length}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {sections.map((section) => (
        <section
          key={section.id}
          id={section.id}
          aria-labelledby={`${section.id}-title`}
          className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-12 last:pb-16"
          data-testid="blog-section"
        >
          <h2 id={`${section.id}-title`} className="text-[28px] font-bold text-foreground">
            {section.title}
          </h2>
          <p className="mt-1 text-base text-text2">{section.description}</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {section.posts.map((post) => (
              <BlogCard key={post.slug} post={post} />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
