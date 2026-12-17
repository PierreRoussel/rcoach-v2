import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  appendLlmsHelpSection,
  buildCloudflareRoutesJson,
  buildLlmsTxt,
  buildSitemapXml,
} from './lib/seo-deploy.mjs'
import {
  listBlogPosts,
  listHelpCoachArticles,
  listPublicSitemapPathsAsync,
  listSitemapLastmodByPath,
} from './lib/public-routes.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(__dirname, '../dist')
const siteUrl = (process.env.VITE_LEGAL_BASE_URL ?? 'https://rcoach.fr').replace(/\/$/, '')

fs.mkdirSync(distDir, { recursive: true })

const publicPaths = await listPublicSitemapPathsAsync()

const blogPosts = listBlogPosts()
const sitemap = buildSitemapXml(siteUrl, publicPaths, listSitemapLastmodByPath(blogPosts))
fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemap, 'utf8')

const routesJson = buildCloudflareRoutesJson(publicPaths)
fs.writeFileSync(path.join(distDir, '_routes.json'), `${JSON.stringify(routesJson, null, 2)}\n`, 'utf8')

const llmsBase = fs.readFileSync(path.resolve(__dirname, '../public/llms.txt'), 'utf8')
const helpArticles = listHelpCoachArticles()
fs.writeFileSync(
  path.join(distDir, 'llms.txt'),
  appendLlmsHelpSection(buildLlmsTxt(llmsBase, siteUrl, blogPosts), siteUrl, helpArticles),
  'utf8',
)

const urlCount = publicPaths.length
console.log(`Wrote sitemap with ${urlCount} URLs to dist/sitemap.xml`)
console.log(`Wrote llms.txt with ${blogPosts.length} blog articles and ${helpArticles.length} help pages`)
console.log(`Wrote Cloudflare _routes.json with ${routesJson.exclude.length} static excludes`)
