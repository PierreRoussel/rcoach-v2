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
  {
    // Jauges (`Progress`) : remplissage = élément graphique porteur d'information (≥ 3:1).
    name: 'champagne CTA (primary / cta / accent-fill) comme remplissage de jauge',
    pattern: /progress-indicator[^\s"'`]*:bg-(?:primary|cta|cta-bg|accent-fill)(?![\w-])/,
  },
  {
    // Séries de graphique (barres, lignes, anneaux, secteurs) : `var(--chart-1…5)`, pas le champagne CTA.
    name: 'champagne CTA (primary / cta-bg / accent-fill) comme couleur de série de graphique',
    pattern:
      /(?:(?:fill|stroke|color)(?:=\{?|:\s*)["'`]var\(--(?:primary|cta-bg|accent-fill)\)|^\s*["'`]var\(--(?:primary|cta-bg|accent-fill)\)["'`],?\s*$)/,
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

/** Blocs `sélecteur { --token: #hex | var(--autre); }` d'un fichier de thème. */
function readThemeBlocks(file: string): Array<{ selector: string; tokens: Record<string, string> }> {
  const css = readFileSync(join(THEMES_DIR, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  return [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector!.trim(),
    tokens: Object.fromEntries(
      [...body!.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6}|var\(--[\w-]+\))\s*;/g)].map(([, k, v]) => [k!, v!]),
    ),
  }))
}

/** Valeur hex d'un jeton, en suivant les alias `var(--autre)`. */
function resolveHex(tokens: Record<string, string>, name: string): string {
  let value = tokens[name]
  for (let depth = 0; value?.startsWith('var(') && depth < 10; depth += 1) {
    value = tokens[value.slice(6, -1)]
  }
  if (!value?.startsWith('#')) throw new Error(`--${name} ne se résout pas en hex`)
  return value
}

/** Jetons résolus par thème (Crème / Obsidienne) × accent (champagne par défaut + accents.css). */
function themeVariants(): Array<{ label: string; tokens: Record<string, string> }> {
  const [light, dark] = readThemeBlocks('sports-candy.css')
  const accents = readThemeBlocks('accents.css')
  return [
    { theme: 'Crème', base: light!, isDark: false },
    { theme: 'Obsidienne', base: dark!, isDark: true },
  ].flatMap(({ theme, base, isDark }) => [
    { label: `${theme} champagne`, tokens: base.tokens },
    ...accents
      .filter((block) => block.selector.includes('.dark') === isDark)
      .map((block) => ({
        label: `${theme} ${/data-accent='(\w+)'/.exec(block.selector)?.[1] ?? block.selector}`,
        tokens: { ...base.tokens, ...block.tokens },
      })),
  ])
}

const CHART_SERIES = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5']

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

  // WCAG 1.4.11 : barres, lignes, anneaux et secteurs ≥ 3:1 sur les fonds de carte et de page.
  it.each(themeVariants())('séries --chart-1…5 ≥ 3:1 sur bg / surface / surface2 et distinctes ($label)', ({ tokens }) => {
    const surfaces = ['bg', 'surface', 'surface2'].map((token) => resolveHex(tokens, token))
    const series = CHART_SERIES.map((token) => resolveHex(tokens, token))
    for (const color of series) {
      for (const surface of surfaces) {
        expect(contrastRatio(color, surface), `${color} sur ${surface}`).toBeGreaterThanOrEqual(3)
      }
    }
    expect(new Set(series.map((color) => color.toLowerCase())).size).toBe(series.length)
  })

  // WCAG 1.4.11 : remplissage de la jauge générique et de ses surcharges `[data-slot=progress-indicator]`.
  it.each(themeVariants())('remplissages de jauge ≥ 3:1 sur bg / surface / surface2 et sur la piste ($label)', ({ tokens }) => {
    const progressSource = readFileSync(join(SRC_DIR, 'components', 'ui', 'progress.tsx'), 'utf8')
    const track = /className=\{cn\(\s*"([^"]*)"/.exec(progressSource)?.[1]?.match(/(?<![\w-])bg-([\w-]+)(?![\w/-])/)?.[1]
    const indicator = /data-slot="progress-indicator"[\s\S]*?cn\("([^"]*)"/.exec(progressSource)?.[1]?.match(/(?<![\w-])bg-([\w-]+)(?![\w/-])/)?.[1]
    expect(track, 'piste par défaut de Progress').toBeTruthy()
    expect(indicator, 'remplissage par défaut de Progress').toBeTruthy()

    const overrides = listSourceFiles(SRC_DIR).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/progress-indicator[^\s"'`]*:bg-([\w-]+)(?![\w/-])/g)].map(([, token]) => token!),
    )
    const fills = [...new Set([indicator!, ...overrides])]
    const surfaces = ['bg', 'surface', 'surface2'].map((token) => resolveHex(tokens, token))
    for (const fill of fills) {
      const hex = resolveHex(tokens, fill)
      for (const surface of [...surfaces, resolveHex(tokens, track!)]) {
        expect(contrastRatio(hex, surface), `--${fill} ${hex} sur ${surface}`).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('cta-bg (primary) reste illisible en texte sur Crème : justifie l’interdiction', () => {
    const [light] = readThemeBlocks('sports-candy.css')
    expect(contrastRatio(light!.tokens['cta-bg']!, light!.tokens.bg!)).toBeLessThan(3)
  })
})
