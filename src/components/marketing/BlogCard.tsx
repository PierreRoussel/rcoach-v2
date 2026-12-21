import { Link } from '@tanstack/react-router'

import { Pill } from '@/design-system'
import type { BlogPostSummary } from '@/lib/seo/blog'
import { formatBlogDate, getBlogCategoryLabel } from '@/lib/seo/blog'

type BlogCardProps = {
  post: BlogPostSummary
}

export function BlogCard({ post }: BlogCardProps) {
  return (
    <article className="overflow-hidden rounded-[20px] bg-surface">
      {post.coverImage ? (
        <Link to="/blog/$slug" params={{ slug: post.slug }} className="block">
          <img
            src={post.coverImage}
            alt=""
            width={1200}
            height={630}
            loading="lazy"
            decoding="async"
            className="aspect-video w-full object-cover"
          />
        </Link>
      ) : null}
      <div className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="secondary" className="text-[13px]">
          {getBlogCategoryLabel(post.category)}
        </Pill>
        <time className="text-[13px] text-text2" dateTime={post.publishedAt}>
          {formatBlogDate(post.publishedAt)}
        </time>
      </div>
      <h3 className="mt-3 font-display text-xl font-bold leading-tight">
        <Link to="/blog/$slug" params={{ slug: post.slug }} className="hover:text-brand-accent">
          {post.title}
        </Link>
      </h3>
      <p className="mt-2 line-clamp-2 text-base text-text2">{post.description}</p>
      <Link
        to="/blog/$slug"
        params={{ slug: post.slug }}
        className="mt-4 inline-flex text-sm font-semibold text-brand-accent hover:underline"
      >
        Lire l’article
      </Link>
      </div>
    </article>
  )
}
