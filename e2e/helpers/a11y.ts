import { expect, type Locator } from '@playwright/test'

/**
 * Zone tactile ≥ `min` px, y compris quand elle est étendue par un pseudo-élément
 * (`before:-inset-*`) autour d'une icône plus petite : on vérifie que les points situés
 * à (min − taille visible) / 2 − 1 px au-delà de chaque bord touchent encore le contrôle.
 */
export async function expectTouchTarget(control: Locator, min = 44): Promise<void> {
  // Centré : hors de portée des barres collantes (nav basse, en-tête).
  await control.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  // Sondage répété : la liste peut encore défiler ou s'animer juste après l'affichage.
  await expect
    .poll(
      () =>
        control.evaluate((element, size) => {
          const rect = element.getBoundingClientRect()
          const cx = rect.left + rect.width / 2
          const cy = rect.top + rect.height / 2
          const dx = Math.max(0, (size - rect.width) / 2 - 1)
          const dy = Math.max(0, (size - rect.height) / 2 - 1)
          const probes: Array<[string, number, number]> = [
            ['gauche', rect.left - dx, cy],
            ['droite', rect.right + dx, cy],
            ['haut', cx, rect.top - dy],
            ['bas', cx, rect.bottom + dy],
          ]
          return probes
            .filter(([, x, y]) => {
              const hit = document.elementFromPoint(x, y)
              return !hit || !element.contains(hit)
            })
            .map(([side]) => side)
        }, min),
      { message: `zone tactile < ${min} px` },
    )
    .toEqual([])
}

/**
 * Contraste WCAG entre la couleur calculée du texte et le premier fond opaque
 * de ses ancêtres (body par défaut). Couleurs `rgb()` / `color(srgb …)` seulement.
 */
export async function textContrastRatio(text: Locator): Promise<number> {
  return contrastWithBackground(text, 'color')
}

/**
 * Contraste WCAG 1.4.11 d'un élément graphique SVG (barre, ligne, secteur…) : `fill` ou
 * `stroke` calculé contre le premier fond opaque de ses ancêtres (la carte du graphique).
 */
export async function graphicContrastRatio(mark: Locator, property: 'fill' | 'stroke' = 'fill'): Promise<number> {
  return contrastWithBackground(mark, property)
}

/**
 * Contraste WCAG 1.4.11 d'un aplat (remplissage de jauge…) : `background-color` calculé de
 * l'élément contre le premier fond opaque de ses ancêtres (la piste de la jauge).
 */
export async function fillContrastRatio(fill: Locator): Promise<number> {
  return contrastWithBackground(fill, 'backgroundColor')
}

async function contrastWithBackground(
  target: Locator,
  property: 'color' | 'fill' | 'stroke' | 'backgroundColor',
): Promise<number> {
  return target.evaluate((element, colorProperty) => {
    const parse = (value: string): number[] | null => {
      const nums = value.match(/[\d.]+/g)?.map(Number)
      if (!nums || nums.length < 3) return null
      const srgb = value.startsWith('color(')
      const alpha = nums.length > 3 ? nums[3]! : 1
      return alpha === 0 ? null : nums.slice(0, 3).map((n) => (srgb ? n : n / 255))
    }
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    let node: Element | null = colorProperty === 'backgroundColor' ? element.parentElement : element
    let background: number[] | null = null
    while (node && !background) {
      background = parse(getComputedStyle(node).backgroundColor)
      node = node.parentElement
    }
    const fg = luminance(parse(getComputedStyle(element)[colorProperty])!)
    const bg = luminance(background ?? [1, 1, 1])
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
  }, property)
}
