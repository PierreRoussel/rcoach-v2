import { JsonLdScript } from '@/components/marketing/JsonLdScript'
import { BLOG_FAQ_HEADING, type BlogFaqItem } from '@/lib/seo/blog-headings'
import { faqPageJsonLd } from '@/lib/seo/json-ld'

type BlogFaqProps = {
  items: BlogFaqItem[] | undefined
}

/**
 * FAQ d'un article (`meta.faq`, seule source) : section visible et JSON-LD FAQPage
 * rendus ensemble — Google exige que les données structurées soient visibles.
 */
export function BlogFaq({ items }: BlogFaqProps) {
  if (!items || items.length === 0) return null

  return (
    <section aria-labelledby={BLOG_FAQ_HEADING.id} className="mt-12 scroll-mt-24" data-testid="blog-faq">
      <JsonLdScript data={faqPageJsonLd(items)} />
      <h2 id={BLOG_FAQ_HEADING.id} className="font-display text-2xl font-black">
        {BLOG_FAQ_HEADING.title}
      </h2>
      <div className="mt-4 space-y-4">
        {items.map((item) => (
          <div key={item.question} className="rounded-[20px] bg-surface px-5 py-4">
            <h3 className="text-base font-bold">{item.question}</h3>
            <p className="mt-2 text-sm text-text2">{item.answer}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
