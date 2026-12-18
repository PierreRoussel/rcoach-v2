import type { Locator } from '@playwright/test'

/**
 * Contraste WCAG entre la couleur calculée du texte et le premier fond opaque
 * de ses ancêtres (body par défaut). Couleurs `rgb()` / `color(srgb …)` seulement.
 */
export async function textContrastRatio(text: Locator): Promise<number> {
  return text.evaluate((element) => {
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
    let node: Element | null = element
    let background: number[] | null = null
    while (node && !background) {
      background = parse(getComputedStyle(node).backgroundColor)
      node = node.parentElement
    }
    const fg = luminance(parse(getComputedStyle(element).color)!)
    const bg = luminance(background ?? [1, 1, 1])
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
  })
}
