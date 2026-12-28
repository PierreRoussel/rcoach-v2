import { test, expect, type Page } from '@playwright/test'

import { expectNoHeadingSkip } from '../helpers/seo-structure'
import { loadLazyImages, prepareStablePage } from '../helpers/stable'

function countFaqPageJsonLd(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      [...document.querySelectorAll('script[type="application/ld+json"]')]
        .map((script) => JSON.parse(script.textContent ?? 'null') as unknown)
        .flatMap((data) => (Array.isArray(data) ? data : [data]))
        .filter((item) => (item as { '@type'?: string } | null)?.['@type'] === 'FAQPage').length,
  )
}

/** Une seule FAQ visible (rendue depuis meta.faq), avec ses questions en h3 et le sommaire qui y mène. */
async function expectSingleVisibleFaq(page: Page) {
  const faqHeading = page.getByRole('heading', { level: 2, name: 'Questions fréquentes' })
  await expect(faqHeading).toHaveCount(1)
  await expect(faqHeading).toBeVisible()
  const faq = page.getByTestId('blog-faq')
  await expect(faq.getByRole('heading', { level: 3 }).first()).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: /Sommaire/i }).getByRole('link', { name: 'Questions fréquentes' }),
  ).toHaveAttribute('href', '#questions-frequentes')
}

test.describe('blog SEO visuel', () => {
  test('index avec couvertures et cartes', async ({ page }) => {
    await page.goto('/blog')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const cover = page.locator('article img[src^="/blog/covers/"]').first()
    await expect(cover).toBeVisible()
    await loadLazyImages(page)

    await expect(page).toHaveScreenshot('blog-index.png', { fullPage: true })
  })

  test('index : articles groupés par thème, un H2 par thème', async ({ page }) => {
    await page.goto('/blog')
    await prepareStablePage(page)

    for (const theme of ['Musculation', 'Nutrition', 'Coaching']) {
      const section = page.getByTestId('blog-section').filter({
        has: page.getByRole('heading', { level: 2, name: theme, exact: true }),
      })
      await expect(section).toHaveCount(1)
      await expect(section.getByRole('heading', { level: 3 }).first()).toBeVisible()
    }
    // Chaque carte appartient à un thème.
    const cards = await page.locator('main article').count()
    expect(await page.getByTestId('blog-section').locator('article').count()).toBe(cards)
    await expectNoHeadingSkip(page)

    await page.getByRole('navigation', { name: 'Thèmes du blog' }).getByRole('link', { name: /Nutrition/ }).click()
    await expect(page).toHaveURL(/#nutrition$/)
  })

  test('article avec sommaire et figure produit', async ({ page }) => {
    await page.goto('/blog/comment-suivre-ses-macros')
    await prepareStablePage(page)

    await expect(page.getByRole('navigation', { name: /Sommaire/i })).toBeVisible()
    await expect(page.locator('img[src="/marketing/phone-diet-light.webp"]')).toBeVisible()
    await expect(page.locator('meta[property="og:image"][content*="blog/covers"]')).toHaveAttribute(
      'content',
      /comment-suivre-ses-macros\.webp/,
    )
  })

  test('article : un seul H1, dates et JSON-LD BlogPosting complets', async ({ page }) => {
    await page.goto('/blog/volume-entrainement-musculation')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.locator('meta[property="article:published_time"]')).toHaveAttribute(
      'content',
      /^\d{4}-\d{2}-\d{2}$/,
    )

    const blogPosting = await page.evaluate(() => {
      for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
        const data = JSON.parse(script.textContent ?? 'null') as unknown
        const items = Array.isArray(data) ? data : [data]
        const found = items.find(
          (item) => (item as { '@type'?: string } | null)?.['@type'] === 'BlogPosting',
        )
        if (found) return found as { dateModified?: string; url?: string; image?: string[] }
      }
      return null
    })
    expect(blogPosting?.dateModified).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(blogPosting?.url).toMatch(/\/blog\/volume-entrainement-musculation$/)
    expect(blogPosting?.image?.some((url) => url.endsWith('.png'))).toBe(true)
  })

  test('article : bloc « À lire aussi » vers d’autres articles', async ({ page }) => {
    await page.goto('/blog/volume-entrainement-musculation')
    await prepareStablePage(page)

    const related = page.getByTestId('blog-related')
    await expect(related.getByRole('heading', { name: 'À lire aussi' })).toBeVisible()
    const links = related.locator('h3 a')
    await expect(links).toHaveCount(3)
    await expect(links.first()).not.toHaveAttribute('href', '/blog/volume-entrainement-musculation')
  })

  for (const slug of [
    'surcharge-progressive-musculation',
    'proteines-par-jour-musculation',
    'calculer-macros-seche-prise-de-masse',
    'echauffement-musculation-montee-en-charge',
    'suivre-seances-montre-wear-os',
  ]) {
    test(`article ${slug} : tableau, FAQ et maillage`, async ({ page }) => {
      await page.goto(`/blog/${slug}`)
      await prepareStablePage(page)

      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expect(page.locator('article table').first()).toBeVisible()
      await expect(page.locator('article table tbody tr').first()).toBeVisible()
      await expect(page.getByTestId('blog-related').locator('h3 a')).toHaveCount(3)
      await expect(page.locator('article a[href^="/blog/"]').first()).toBeVisible()

      expect(await countFaqPageJsonLd(page)).toBe(1)
      await expectSingleVisibleFaq(page)
    })
  }

  for (const slug of ['logiciel-coaching-sportif-choisir', 'programme-full-body-3-jours']) {
    test(`article ${slug} : FAQ du JSON-LD visible une seule fois`, async ({ page }) => {
      await page.goto(`/blog/${slug}`)
      await prepareStablePage(page)

      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expectSingleVisibleFaq(page)
      expect(await countFaqPageJsonLd(page)).toBe(1)
    })
  }

  test('article sans meta.faq : ni FAQ visible ni JSON-LD FAQPage', async ({ page }) => {
    await page.goto('/blog/volume-entrainement-musculation')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByTestId('blog-faq')).toHaveCount(0)
    expect(await countFaqPageJsonLd(page)).toBe(0)
  })

  for (const slug of [
    'suivre-adherence-clients-coaching-distance',
    'bilan-hebdomadaire-coaching-sportif',
    'coach-sportif-nutrition-limites-legales',
  ]) {
    test(`article coach ${slug} : résumé, FAQ visible et liens vers l’aide coach`, async ({ page }) => {
      await page.goto(`/blog/${slug}`)
      await prepareStablePage(page)

      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expect(page.locator('article p strong', { hasText: 'En bref' }).first()).toBeVisible()
      await expect(page.locator('article table tbody tr').first()).toBeVisible()
      await expectSingleVisibleFaq(page)
      await expect(page.locator('article a[href^="/help/coach/"]').first()).toBeVisible()
      await expect(page.locator('article a[href="/pour-les-coachs"]').first()).toBeVisible()
      await expect(page.getByTestId('blog-related').locator('h3 a')).toHaveCount(3)
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        new RegExp(`blog/covers/${slug}\\.webp`),
      )
    })
  }
})

