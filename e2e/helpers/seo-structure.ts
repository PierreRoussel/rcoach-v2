import { expect, type Page } from '@playwright/test'

/** Niveaux des titres de `main`, dans l'ordre du document. */
export function mainHeadingLevels(page: Page): Promise<number[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('main :is(h1, h2, h3, h4, h5, h6)')].map((heading) =>
      Number(heading.tagName.slice(1)),
    ),
  )
}

/** Un seul H1, en tête, et aucun saut de niveau (H1 → H3, H2 → H4…). */
export async function expectNoHeadingSkip(page: Page): Promise<void> {
  const levels = await mainHeadingLevels(page)
  expect(levels[0], `titres : ${levels.join(' ')}`).toBe(1)
  expect(levels.filter((level) => level === 1)).toHaveLength(1)
  levels.forEach((level, index) => {
    if (index > 0) {
      expect(level, `saut de niveau en position ${index} : ${levels.join(' ')}`).toBeLessThanOrEqual(
        levels[index - 1] + 1,
      )
    }
  })
}

type TextSizeReport = {
  smallest: number
  smallestText: string
  smallRunningText: Array<{ size: number; text: string }>
}

/**
 * Tailles de texte visibles dans `main` : plus petite taille rencontrée, et
 * paragraphes courants (≥ 60 caractères, hors maquettes d'écran) sous `runningMin`.
 */
export function mainTextSizes(page: Page, runningMin = 16): Promise<TextSizeReport> {
  return page.evaluate((min) => {
    const report: TextSizeReport = { smallest: Infinity, smallestText: '', smallRunningText: [] }
    const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim() ?? ''
      const element = node.parentElement
      if (!text || !element) continue
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      if (rect.width <= 1 || rect.height <= 1 || style.visibility === 'hidden') continue
      const size = Number.parseFloat(style.fontSize)
      if (size < report.smallest) {
        report.smallest = size
        report.smallestText = text.slice(0, 60)
      }
    }
    for (const paragraph of document.querySelectorAll<HTMLElement>('main p')) {
      const text = paragraph.innerText.trim()
      if (text.length < 60 || paragraph.closest('.mkt-demo')) continue
      const size = Number.parseFloat(getComputedStyle(paragraph).fontSize)
      if (size < min) report.smallRunningText.push({ size, text: text.slice(0, 60) })
    }
    return report
  }, runningMin)
}
