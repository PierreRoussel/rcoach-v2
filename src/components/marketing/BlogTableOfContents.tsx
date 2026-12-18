import type { BlogHeading } from '@/lib/seo/blog-headings'

type BlogTableOfContentsProps = {
  headings: BlogHeading[]
}

export function BlogTableOfContents({ headings }: BlogTableOfContentsProps) {
  if (headings.length < 3) return null

  return (
    <nav aria-label="Sommaire de l’article" className="rounded-2xl bg-surface2 p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">Sommaire</p>
      <ol className="mt-3 space-y-2 text-sm">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a href={`#${heading.id}`} className="font-medium text-foreground hover:text-brand-accent">
              {heading.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}