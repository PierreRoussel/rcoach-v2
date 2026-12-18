import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// Garde-fou contraste : `primary` = couleur de CTA (champagne `--cta-bg`). En thème Crème,
// elle tombe à ~1,6–2,3:1 sur bg / surface / surface2 → illisible en texte, lien ou picto.
// Texte, lien et icône d'accent → `brand-accent` (≥ 5,5:1 en clair, identique à `primary`
// en Obsidienne). `bg-primary` / `text-primary-foreground` (CTA) restent autorisés.
const SRC_DIR = join(process.cwd(), 'src')
const THEMES_DIR = join(SRC_DIR, 'design-system', 'themes')

/**
 * Exceptions justifiées : `chemin relatif à src` → raison. N'ajouter une entrée que si
 * le texte est posé sur un fond toujours sombre (indépendant du thème), contraste calculé ≥ 4,5:1.
 */
const ALLOWED: Record<string, string> = {
  // Flèche de l'infobulle : `fill-primary` reprend le fond `bg-primary` de la bulle (aplat, pas du texte).
  'components/ui/tooltip.tsx': 'flèche assortie au fond de la bulle bg-primary',
}

const FORBIDDEN: Array<{ name: string; pattern: RegExp }> = [
  {
    name: 'text-primary (et hover:/group-hover:/prose-a:…) comme couleur de texte',
    pattern: /(?<![\w-])(?:[\w[\]&>=-]+:)*text-primary(?![\w-])/,
  },
  {
    name: 'fill-primary / stroke-primary sur un picto',
    pattern: /(?<![\w-])(?:[\w[\]&>=-]+:)*(?:fill|stroke)-primary(?![\w-])/,
  },
]

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return listSourceFiles(path)
    if (!/\.(ts|tsx|css|mdx?)$/.test(entry.name)) return []
    if (/\.(test|spec|stories|gen)\.tsx?$/.test(entry.name)) return []
    return [path]
  })
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

/** Blocs `sélecteur { --token: #hex; }` d'un fichier de thème. */
function readThemeBlocks(file: string): Array<{ selector: string; tokens: Record<string, string> }> {
  const css = readFileSync(join(THEMES_DIR, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  return [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector!.trim(),
    tokens: Object.fromEntries(
      [...body!.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map(([, k, v]) => [k!, v!]),
    ),
  }))
}

describe('contraste des couleurs d’accent', () => {
  it.each(FORBIDDEN)('aucun $name', ({ pattern }) => {
    const offenders = listSourceFiles(SRC_DIR).flatMap((file) => {
      const rel = relative(SRC_DIR, file).replaceAll('\\', '/')
      if (ALLOWED[rel]) return []
      return readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, index) => (pattern.test(line) ? [`${rel}:${index + 1}: ${line.trim()}`] : []))
    })
    expect(offenders).toEqual([])
  })

  it('brand-accent ≥ 4,5:1 sur bg / surface / surface2 en Crème, pour chaque accent', () => {
    const [light] = readThemeBlocks('sports-candy.css')
    const surfaces = ['bg', 'surface', 'surface2'].map((token) => light!.tokens[token]!)
    const accents = [
      light!.tokens['brand-accent']!,
      ...readThemeBlocks('accents.css')
        .filter((block) => !block.selector.includes('.dark'))
        .map((block) => block.tokens['brand-accent']!),
    ]
    expect(accents.length).toBeGreaterThan(1)
    for (const accent of accents) {
      for (const surface of surfaces) {
        expect(contrastRatio(accent, surface), `${accent} sur ${surface}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('cta-bg (primary) reste illisible en texte sur Crème : justifie l’interdiction', () => {
    const [light] = readThemeBlocks('sports-candy.css')
    expect(contrastRatio(light!.tokens['cta-bg']!, light!.tokens.bg!)).toBeLessThan(3)
  })
})
