import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'

import { createElement, Fragment, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { HelmetProvider } from 'react-helmet-async'
import { describe, expect, it, vi } from 'vitest'

import { BlogArticleLayout } from '@/components/marketing/BlogArticleLayout'
import { BlogFaq } from '@/components/marketing/BlogFaq'
import type { BlogPost } from '@/lib/seo/blog'
import { blogContentManifest } from '@/lib/seo/blog-content.manifest'
import { BLOG_FAQ_HEADING, blogTocHeadings } from '@/lib/seo/blog-headings'
import { parseBlogPostMeta, stripMdxExports, type BlogPostMetaParsed } from '@/lib/seo/blog-meta'

/**
 * La FAQ d'un article vient de `meta.faq` (seule source) : le layout la rend une
 * seule fois, visible, et n'émet le JSON-LD FAQPage que si cette FAQ est affichée.
 */

// `@/lib/seo/blog` charge les MDX via import.meta.glob (plugin MDX absent de Vitest).
vi.mock('@/lib/seo/blog', () => ({
  getBlogPostSummaries: () => [],
  getBlogCategoryLabel: () => 'Catégorie',
  formatBlogDate: (isoDate: string) => isoDate,
  formatBlogReadingTime: (minutes: number) => `${minutes} min de lecture`,
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, className }: { children?: ReactNode; className?: string }) =>
    createElement('a', { className }, children),
}))

const BLOG_DIR = join(process.cwd(), 'src/content/blog')

type Article = { slug: string; meta: BlogPostMetaParsed; body: string }

function readArticles(): Article[] {
  return readdirSync(BLOG_DIR)
    .filter((file) => file.endsWith('.mdx'))
    .map((file) => {
      const slug = file.replace(/\.mdx$/, '')
      const raw = readFileSync(join(BLOG_DIR, file), 'utf8').replace(/\r\n/g, '\n')
      const literal = /^export const meta = (\{[\s\S]*?\n\})/m.exec(raw)?.[1]
      if (!literal) throw new Error(`meta introuvable : ${slug}`)
      const meta = parseBlogPostMeta(runInNewContext(`(${literal})`), slug)
      return { slug, meta, body: stripMdxExports(raw) }
    })
}

/** Corps MDX réduit à ses titres ## / ### : suffit à détecter une FAQ en double. */
function headingsOnlyContent(body: string) {
  return function Content() {
    const nodes = [...body.matchAll(/^(#{2,3})\s+(.+)$/gm)].map((match, index) =>
      createElement(match[1] === '##' ? 'h2' : 'h3', { key: index }, match[2]),
    )
    return createElement(Fragment, null, nodes)
  }
}

function renderArticle({ slug, meta, body }: Article): string {
  const post: BlogPost = {
    slug,
    ...meta,
    readingMinutes: 5,
    headings: blogContentManifest[slug]?.headings ?? [],
    Content: headingsOnlyContent(body),
  }
  return renderToStaticMarkup(
    createElement(
      HelmetProvider,
      { context: {} },
      createElement(BlogArticleLayout, { post, Content: post.Content }),
    ),
  )
}

function count(html: string, pattern: RegExp): number {
  return html.match(pattern)?.length ?? 0
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;')
}

const articles = readArticles()
const withFaq = articles.filter((article) => (article.meta.faq?.length ?? 0) > 0)

describe('BlogFaq', () => {
  it('ne rend rien (ni section ni JSON-LD) sans questions', () => {
    expect(renderToStaticMarkup(createElement(BlogFaq, { items: undefined }))).toBe('')
    expect(renderToStaticMarkup(createElement(BlogFaq, { items: [] }))).toBe('')
  })

  it('rend un h2, une question en h3 par entrée, la réponse et le JSON-LD FAQPage', () => {
    const items = [
      { question: 'Première question ?', answer: 'Première réponse.' },
      { question: 'Seconde question ?', answer: 'Seconde réponse.' },
    ]
    const html = renderToStaticMarkup(createElement(BlogFaq, { items }))
    expect(count(html, /<h2[\s>]/g)).toBe(1)
    expect(html).toContain(`id="${BLOG_FAQ_HEADING.id}"`)
    expect(count(html, /<h3[\s>]/g)).toBe(2)
    expect(html).toContain('Seconde réponse.')
    expect(count(html, /"FAQPage"/g)).toBe(1)
  })

  it('ajoute la FAQ au sommaire seulement si l’article en a une', () => {
    const headings = [{ id: 'a', title: 'A' }]
    expect(blogTocHeadings(headings, undefined)).toEqual(headings)
    expect(blogTocHeadings(headings, [])).toEqual(headings)
    expect(blogTocHeadings(headings, [{ question: 'Q ?', answer: 'R.' }]).at(-1)).toEqual(BLOG_FAQ_HEADING)
  })
})

describe('FAQ des articles du blog', () => {
  it('couvre les articles qui publient une FAQ', () => {
    expect(withFaq.length).toBeGreaterThanOrEqual(13)
  })

  it.each(withFaq.map((article) => [article.slug, article] as const))(
    '%s : pas de FAQ écrite en dur dans le MDX (meta.faq est la seule source)',
    (_slug, { body, meta }) => {
      expect(body).not.toMatch(/^#{2,3}\s+Questions fréquentes/im)
      for (const { question } of meta.faq ?? []) {
        expect(body, question).not.toContain(`### ${question}`)
      }
    },
  )

  it.each(articles.map((article) => [article.slug, article] as const))(
    '%s : une FAQ visible au plus, JSON-LD FAQPage seulement si elle est rendue',
    (_slug, article) => {
      const html = renderArticle(article)
      const faq = article.meta.faq ?? []
      const visibleFaqs = count(html, /<h2[^>]*>Questions fréquentes<\/h2>/g)

      expect(count(html, /<h1[\s>]/g)).toBe(1)
      expect(count(html, /"FAQPage"/g)).toBe(visibleFaqs)
      expect(visibleFaqs).toBe(faq.length > 0 ? 1 : 0)
      for (const { question, answer } of faq) {
        expect(count(html, new RegExp(`<h3[^>]*>${escapeRegExp(escapeHtml(question))}</h3>`, 'g')), question).toBe(1)
        expect(html, question).toContain(escapeHtml(answer))
      }
    },
  )
})

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
