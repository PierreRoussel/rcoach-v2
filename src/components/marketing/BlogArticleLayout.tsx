import { Link } from '@tanstack/react-router'
import type { ComponentType } from 'react'

import { BlogCard } from '@/components/marketing/BlogCard'
import { BlogFaq } from '@/components/marketing/BlogFaq'
import { BlogTableOfContents } from '@/components/marketing/BlogTableOfContents'
import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { MarketingCta } from '@/components/marketing/MarketingCta'
import { Pill } from '@/design-system'
import { PageMeta } from '@/lib/seo/PageMeta'
import type { BlogPost } from '@/lib/seo/blog'
import {
  formatBlogDate,
  formatBlogReadingTime,
  getBlogPostSummaries,
  getBlogCategoryLabel,
} from '@/lib/seo/blog'
import { blogTocHeadings } from '@/lib/seo/blog-headings'
import { pickRelatedPosts } from '@/lib/seo/blog-related'
import { blogPostingJsonLd, breadcrumbJsonLd } from '@/lib/seo/json-ld'

type BlogArticleLayoutProps = {
  post: BlogPost
  Content: ComponentType
}

export function BlogArticleLayout({ post, Content }: BlogArticleLayoutProps) {
  const { slug, coverImage, headings, readingMinutes, tags } = post
  const relatedPosts = pickRelatedPosts(post, getBlogPostSummaries())

  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <PageMeta
        title={post.title}
        description={post.description}
        path={`/blog/${slug}`}
        ogImage={coverImage}
        ogType="article"
        publishedTime={post.publishedAt}
        modifiedTime={post.updatedAt}
      />
      <JsonLdScript
        data={[
          blogPostingJsonLd(post),
          breadcrumbJsonLd([
            { name: 'Accueil', path: '/' },
            { name: 'Blog', path: '/blog' },
            { name: post.title, path: `/blog/${slug}` },
          ]),
        ]}
      />

      <Link to="/blog" className="text-sm font-semibold text-brand-accent hover:underline">
        ← Retour au blog
      </Link>

      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="secondary">{getBlogCategoryLabel(post.category)}</Pill>
          <time className="text-sm text-muted-foreground" dateTime={post.publishedAt}>
            {formatBlogDate(post.publishedAt)}
          </time>
          {post.updatedAt && post.updatedAt > post.publishedAt ? (
            <span className="text-sm text-muted-foreground">
              · Mis à jour le{' '}
              <time dateTime={post.updatedAt}>{formatBlogDate(post.updatedAt)}</time>
            </span>
          ) : null}
          <span className="text-sm text-muted-foreground" aria-label="Durée de lecture">
            · {formatBlogReadingTime(readingMinutes)}
          </span>
        </div>
        <h1 className="mt-4 font-display text-4xl font-black leading-tight">{post.title}</h1>
        <p className="mt-3 text-lg text-muted-foreground">{post.description}</p>
        {coverImage ? (
          <img
            src={coverImage}
            alt=""
            width={1200}
            height={630}
            className="mt-6 aspect-video w-full rounded-2xl object-cover"
          />
        ) : null}
      </header>

      <div className="mt-8">
        <BlogTableOfContents headings={blogTocHeadings(headings, post.faq)} />
      </div>

      <div className="prose prose-neutral mt-8 max-w-none dark:prose-invert prose-headings:font-display prose-headings:font-black prose-a:text-brand-accent">
        <Content />
      </div>

      <BlogFaq items={post.faq} />

      {tags.length > 0 ? (
        <div className="mt-8 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <Pill key={tag} tone="secondary" className="text-[10px]">
              #{tag}
            </Pill>
          ))}
        </div>
      ) : null}

      {relatedPosts.length > 0 ? (
        <section aria-labelledby="blog-related-title" className="mt-12" data-testid="blog-related">
          <h2 id="blog-related-title" className="font-display text-2xl font-black">
            À lire aussi
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {relatedPosts.map((related) => (
              <BlogCard key={related.slug} post={related} />
            ))}
          </div>
        </section>
      ) : null}

      <MarketingCta
        title="Passez à l’action"
        description="Appliquez ces conseils directement dans RCoach : séances, nutrition et suivi en un seul endroit."
      />
    </article>
  )
}