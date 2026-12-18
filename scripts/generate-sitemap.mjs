import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  appendLlmsFullHelpText,
  appendLlmsHelpSection,
  buildCloudflareRoutesJson,
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildSitemapXml,
  mdxBodyToMarkdown,
} from './lib/seo-deploy.mjs'
import { listStaticPageLastmodByPath } from './lib/static-lastmod.mjs'
import {
  MARKETING_STATIC_PATHS,
  listBlogPosts,
  listHelpArticles,
  HELP_AUDIENCES,
  listPublicSitemapPathsAsync,
  listSitemapLastmodByPath,
} from './lib/public-routes.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(__dirname, '../dist')
const siteUrl = (process.env.VITE_LEGAL_BASE_URL ?? 'https://rcoach.fr').replace(/\/$/, '')

fs.mkdirSync(distDir, { recursive: true })

const publicPaths = await listPublicSitemapPathsAsync()

const blogPosts = listBlogPosts()
const lastmodByPath = {
  ...listStaticPageLastmodByPath(MARKETING_STATIC_PATHS),
  ...listSitemapLastmodByPath(blogPosts),
}
const sitemap = buildSitemapXml(siteUrl, publicPaths, lastmodByPath)
fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemap, 'utf8')

const routesJson = buildCloudflareRoutesJson(publicPaths)
fs.writeFileSync(path.join(distDir, '_routes.json'), `${JSON.stringify(routesJson, null, 2)}\n`, 'utf8')

const llmsBase = fs.readFileSync(path.resolve(__dirname, '../public/llms.txt'), 'utf8')
const helpArticlesByAudience = HELP_AUDIENCES.map((audience) => [audience, listHelpArticles(audience)])
const helpArticles = helpArticlesByAudience.flatMap(([, articles]) => articles)
const llmsText = helpArticlesByAudience.reduce(
  (text, [audience, articles]) => appendLlmsHelpSection(text, siteUrl, articles, audience),
  buildLlmsTxt(llmsBase, siteUrl, blogPosts),
)
fs.writeFileSync(path.join(distDir, 'llms.txt'), llmsText, 'utf8')
const llmsFull = appendLlmsFullHelpText(
  buildLlmsFullTxt(
    llmsText,
    siteUrl,
    blogPosts.map((post) => ({ ...post, body: mdxBodyToMarkdown(post.source) })),
  ),
  siteUrl,
  helpArticles,
)
fs.writeFileSync(path.join(distDir, 'llms-full.txt'), llmsFull, 'utf8')

const urlCount = publicPaths.length
console.log(`Wrote sitemap with ${urlCount} URLs to dist/sitemap.xml`)
console.log(
  `Wrote llms.txt and llms-full.txt with ${blogPosts.length} blog articles and ${helpArticles.length} help pages`,
)
console.log(`Wrote Cloudflare _routes.json with ${routesJson.exclude.length} static excludes`)
