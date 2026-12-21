import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '../..')
const srcDir = path.join(repoRoot, 'src')

/** Fichiers de route candidats d'une page publique (layout `_marketing` ou racine). */
export function routeFileCandidates(routePath) {
  const segment = routePath.replace(/^\/+|\/+$/g, '')
  if (segment === '') {
    return ['routes/_marketing/index.tsx']
  }
  // Hubs des groupes musculaires : une seule route dynamique (`exercices/$group`).
  if (/^exercices\/[^/]+$/.test(segment)) {
    return ['routes/_marketing/exercices/$group/index.tsx']
  }
  return [
    `routes/_marketing/${segment}.tsx`,
    `routes/_marketing/${segment}/index.tsx`,
    `routes/${segment}.tsx`,
    `routes/${segment}/index.tsx`,
  ]
}

/**
 * Sources d'une page : son fichier de route et les modules de contenu ou de
 * vue marketing qu'il importe directement (là où vit le texte de la page).
 */
export function pageSourceFiles(routePath, readFile = (file) => fs.readFileSync(file, 'utf8')) {
  const routeFile = routeFileCandidates(routePath)
    .map((relative) => path.join(srcDir, relative))
    .find((file) => fs.existsSync(file))
  if (!routeFile) {
    return []
  }

  const imports = [
    ...readFile(routeFile).matchAll(/from '@\/((?:content|components\/marketing)\/[^']+)'/g),
  ].map((match) => match[1])
  const importedFiles = imports
    .flatMap((specifier) => ['.ts', '.tsx', '/index.ts'].map((ext) => path.join(srcDir, `${specifier}${ext}`)))
    .filter((file) => fs.existsSync(file))

  return [routeFile, ...new Set(importedFiles)]
}

function git(args) {
  const result = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8', timeout: 120_000 })
  return result.status === 0 ? result.stdout.trim() : null
}

/**
 * Historique complet nécessaire aux dates par fichier. Les builds Cloudflare Pages
 * clonent en superficiel : on rapatrie alors les commits et arbres (sans blobs).
 * `SITEMAP_GIT_UNSHALLOW=0` désactive ce rapatriement. Renvoie `false` sans git.
 */
export function ensureFullGitHistory(run = git, env = process.env) {
  const shallow = run(['rev-parse', '--is-shallow-repository'])
  if (shallow === 'false') {
    return true
  }
  if (shallow !== 'true' || env.SITEMAP_GIT_UNSHALLOW === '0') {
    return false
  }
  run(['fetch', '--unshallow', '--filter=blob:none', '--quiet'])
  return run(['rev-parse', '--is-shallow-repository']) === 'false'
}

/**
 * `lastmod` des pages statiques : date (AAAA-MM-JJ) du dernier commit qui a
 * touché leurs sources. Rien si l'historique git reste absent ou superficiel
 * (clone `--depth 1` sans accès au dépôt) : une date de build fausserait le signal.
 */
export function listStaticPageLastmodByPath(paths, { hasHistory = ensureFullGitHistory } = {}) {
  if (!hasHistory()) {
    return {}
  }

  const entries = []
  for (const routePath of paths) {
    const files = pageSourceFiles(routePath)
    if (files.length === 0) continue
    const date = git(['log', '-1', '--format=%cs', '--', ...files.map((file) => path.relative(repoRoot, file))])
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      entries.push([routePath, date])
    }
  }
  return Object.fromEntries(entries)
}
