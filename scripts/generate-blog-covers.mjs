/**
 * Génère les visuels OG 1200×630 (WebP) pour les articles du blog.
 * Usage : node scripts/generate-blog-covers.mjs
 */
import { execSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const blogDir = join(ROOT, 'src/content/blog')
const outDir = join(ROOT, 'public/blog/covers')

const CATEGORY_PHONE = {
  nutrition: 'public/marketing/phone-diet.png',
  musculation: 'public/marketing/phone-stats.png',
  coaching: 'public/marketing/phone-home.png',
  general: 'public/marketing/phone-home.png',
}

mkdirSync(outDir, { recursive: true })

function parseMetaField(content, field) {
  const re = new RegExp(`${field}:\\s*'([^']*)'|"([^"]*)"`)
  const match = re.exec(content)
  return match?.[1] ?? match?.[2] ?? ''
}

for (const file of readdirSync(blogDir).filter((name) => name.endsWith('.mdx'))) {
  const slug = file.replace(/\.mdx$/, '')
  const content = readFileSync(join(blogDir, file), 'utf8')
  const title = parseMetaField(content, 'title') || slug
  const category = parseMetaField(content, 'category') || 'general'
  const phone = CATEGORY_PHONE[category] ?? CATEGORY_PHONE.general
  const out = join(outDir, `${slug}.webp`)
  const shortTitle = title.length > 48 ? `${title.slice(0, 45)}…` : title
  const escaped = shortTitle.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'")

  const cmd = [
    'ffmpeg -y',
    '-f lavfi -i color=c=0x1E232C:s=1200x630',
    `-i ${join(ROOT, phone)}`,
    "-filter_complex \"[1:v]scale=300:-1[phone];[0:v][phone]overlay=72:main_h-overlay_h-48[base];[base]drawtext=fontcolor=0xF7F5FB:fontsize=38:x=420:y=230:text='" +
      escaped +
      "':font=Sans[final]\"",
    '-map [final]',
    '-frames:v 1',
    '-c:v libwebp',
    '-quality 82',
    out,
  ].join(' ')

  execSync(cmd, { stdio: 'inherit', cwd: ROOT })
  console.log('wrote', out)
}