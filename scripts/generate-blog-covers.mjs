/**
 * Génère les visuels OG 1200×630 (WebP) pour les articles du blog.
 * Usage : node scripts/generate-blog-covers.mjs [slug …]
 * (sans argument : tous les articles ; avec des slugs : seulement ceux-là).
 */
import { execSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const blogDir = join(ROOT, 'src/content/blog')
const outDir = join(ROOT, 'public/blog/covers')

const CATEGORY_PHONE = {
  nutrition: 'public/marketing/phone-diet.png',
  musculation: 'public/marketing/phone-stats.png',
  coaching: 'public/marketing/phone-home.png',
  general: 'public/marketing/phone-home.png',
}

mkdirSync(outDir, { recursive: true })

/**
 * Police du titre : `BLOG_COVER_FONTFILE` (chemin d'un .ttf, utile sous Windows
 * où fontconfig n'a pas de configuration), sinon la famille système « Sans ».
 */
const FONT_OPTION = process.env.BLOG_COVER_FONTFILE
  ? `fontfile='${process.env.BLOG_COVER_FONTFILE.replace(/\\/g, '/').replace(/:/g, '\\:')}'`
  : 'font=Sans'

/** Titre sur 4 lignes maximum (≈ 26 caractères), pour ne pas déborder de l'image. */
function wrapTitle(title, maxChars = 26, maxLines = 4) {
  const lines = []
  // Ponctuation double française (« : », « ? »…) collée au mot précédent : jamais en début de ligne.
  const words = title.split(/\s+/).reduce((acc, word) => {
    if (/^[:;!?»]+$/.test(word) && acc.length > 0) acc[acc.length - 1] += ` ${word}`
    else acc.push(word)
    return acc
  }, [])
  for (const word of words) {
    const last = lines[lines.length - 1]
    if (last !== undefined && `${last} ${word}`.length <= maxChars) {
      lines[lines.length - 1] = `${last} ${word}`
    } else {
      lines.push(word)
    }
  }
  if (lines.length > maxLines) {
    lines.length = maxLines
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[\s,;:.–—-]+$/, '')}…`
  }
  return lines
}

function escapeDrawtext(text) {
  return text.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/%/g, '\\%')
}

function parseMetaField(content, field) {
  const re = new RegExp(`${field}:\\s*'([^']*)'|"([^"]*)"`)
  const match = re.exec(content)
  return match?.[1] ?? match?.[2] ?? ''
}

const onlySlugs = new Set(process.argv.slice(2))

for (const file of readdirSync(blogDir).filter((name) => name.endsWith('.mdx'))) {
  const slug = file.replace(/\.mdx$/, '')
  if (onlySlugs.size > 0 && !onlySlugs.has(slug)) {
    continue
  }
  const content = readFileSync(join(blogDir, file), 'utf8')
  const title = parseMetaField(content, 'title') || slug
  const category = parseMetaField(content, 'category') || 'general'
  const phone = CATEGORY_PHONE[category] ?? CATEGORY_PHONE.general
  const out = join(outDir, `${slug}.webp`)
  const lines = wrapTitle(title)
  const lineHeight = 60
  const firstLineY = Math.round(315 - (lines.length * lineHeight) / 2)
  const drawtext = lines
    .map(
      (line, index) =>
        `drawtext=fontcolor=0xF7F5FB:fontsize=46:x=420:y=${firstLineY + index * lineHeight}:text='${escapeDrawtext(line)}':${FONT_OPTION}`,
    )
    .join(',')

  const cmd = [
    'ffmpeg -y -loglevel error',
    '-f lavfi -i color=c=0x1E232C:s=1200x630',
    `-i ${join(ROOT, phone)}`,
    `-filter_complex "[1:v]scale=300:-1[phone];[0:v][phone]overlay=72:main_h-overlay_h-48[base];[base]${drawtext}[final]"`,
    '-map [final]',
    '-frames:v 1',
    '-c:v libwebp',
    '-quality 82',
    out,
  ].join(' ')

  execSync(cmd, { stdio: 'inherit', cwd: ROOT })
  console.log('wrote', out)
}