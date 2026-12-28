import { test, expect } from '@playwright/test'

import { expectCoachHeaderLinkVisible } from '../helpers/marketing-nav'
import { loadLazyImages, prepareStablePage } from '../helpers/stable'
import { expectTouchTarget, textContrastRatio } from '../helpers/a11y'
import { mainTextSizes } from '../helpers/seo-structure'

test.describe('marketing landing', () => {
  test('home visual', async ({ page }) => {
    await page.goto('/')
    await prepareStablePage(page)

    const playLink = page.getByRole('link', { name: /Google Play/i }).first()
    await expect(playLink).toBeVisible()
    await expect(playLink).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=com.rcoach.app',
    )

    await expectCoachHeaderLinkVisible(page)

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    await expect(
      page.getByRole('heading', { name: /macros, poids et séances/i }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: /tracker « simple et gratuit »/i }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: /noter ses macros gratuitement/i }),
    ).toBeVisible()

    await loadLazyImages(page)
    await expect(page).toHaveScreenshot('marketing-home.png', {
      fullPage: true,
    })
  })

  for (const route of ['/', '/tarifs', '/help', '/about', '/legal/privacy']) {
    test(`seo head is unique and self-canonical on ${route}`, async ({ page }) => {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()

      const canonical = page.locator('head link[rel="canonical"]')
      await expect(canonical).toHaveCount(1)
      const href = await canonical.getAttribute('href')
      expect(new URL(href ?? '').pathname).toBe(route)

      await expect(page.locator('head meta[name="description"]')).toHaveCount(1)
      await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute(
        'content',
        /\.(png|webp|jpe?g)$/,
      )
      await expect(page.locator('head meta[property="og:locale:alternate"]')).toHaveCount(0)
      await expect(page.locator('head meta[property="og:image:alt"]')).toHaveCount(1)
      await expect(page.locator('head meta[property="og:image:width"]')).toHaveAttribute(
        'content',
        '1200',
      )
    })
  }

  test('about page lives in the marketing shell with facts and footer links', async ({ page }) => {
    await page.goto('/about')
    await prepareStablePage(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByTestId('about-page').getByText('Plateformes')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Pour les coachs' })).toBeVisible()

    const footer = page.locator('footer')
    await expect(footer.getByRole('link', { name: 'Modèles de séance' })).toHaveAttribute(
      'href',
      '/modeles-seance',
    )
    await expect(footer.getByRole('link', { name: 'Générateur de séance' })).toHaveAttribute(
      'href',
      '/generateur-entrainement',
    )

    // Liens d'accent en brand-accent : AA (4,5:1) sur le fond Crème.
    const discover = page.getByRole('navigation', { name: 'Découvrir RCoach' })
    for (const name of ['Fonctionnalités', 'Tarifs']) {
      expect(await textContrastRatio(discover.getByRole('link', { name }))).toBeGreaterThanOrEqual(4.5)
    }
  })

  test('mobile menu button keeps a 44 px touch target', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/about')
    await prepareStablePage(page)
    const menu = page.getByRole('button', { name: 'Ouvrir le menu' })
    await expect(menu).toBeVisible()
    // Bouton visible inchangé (40 px), zone de clic étendue par pseudo-élément.
    expect(Math.round((await menu.boundingBox())!.width)).toBe(40)
    await expectTouchTarget(menu)
    await menu.click()
    await expect(page.getByRole('navigation', { name: 'Navigation mobile' })).toBeVisible()
  })

  test('serves llms.txt for answer engines', async ({ request }) => {
    const response = await request.get('/llms.txt')
    expect(response.ok()).toBeTruthy()
    const body = await response.text()
    expect(body).toContain('com.rcoach.app')
    expect(body.toLowerCase()).toMatch(/macro/)
    expect(body).toContain('https://play.google.com/store/apps/details?id=com.rcoach.app')
  })

  test('hero demo validates set then shows recap without history CTA', async ({ page }) => {
    await page.goto('/')

    await page.getByTestId('demo-validate-set').first().click()
    await expect(page.getByTestId('demo-validate-set').first()).toContainText('Série validée')

    await page.getByTestId('demo-finish-session').first().click()
    const recap = page.getByTestId('demo-recap').first()
    await expect(recap).toBeVisible()
    await expect(recap).toContainText('nouveaux records')
    await expect(recap.getByRole('button', { name: /historique/i })).toHaveCount(0)

    await page.locator('#demo').scrollIntoViewIfNeeded()
    await expect(page.locator('#demo img[src="/marketing/phone-home-light.webp"]')).toBeVisible()
    await expect(page.locator('#demo img[src="/marketing/phone-stats-light.webp"]')).toBeVisible()
  })

  test('theme toggle switches site, hero demo and product screens to dark', async ({ page }) => {
    await page.goto('/')
    const html = page.locator('html')
    await expect(html).not.toHaveClass(/\bdark\b/)
    await expect(html).toHaveAttribute('data-accent', 'champagne')

    const demo = page.locator('.mkt-demo').first()
    const lightDemoBg = await demo.evaluate((el) => getComputedStyle(el).backgroundColor)

    await page.getByRole('button', { name: 'Activer le mode sombre' }).first().click()

    await expect(html).toHaveClass(/\bdark\b/)
    await expect(html).toHaveAttribute('data-accent', 'champagne')
    await expect(page.getByRole('button', { name: 'Activer le mode clair' }).first()).toBeVisible()
    await expect
      .poll(() => demo.evaluate((el) => getComputedStyle(el).backgroundColor))
      .not.toBe(lightDemoBg)
    await expect(demo).toHaveCSS('background-color', 'rgb(30, 35, 44)')

    await page.locator('#demo').scrollIntoViewIfNeeded()
    await expect(page.locator('#demo img[src="/marketing/phone-home.webp"]')).toBeVisible()
    await expect(page.locator('#demo img[src="/marketing/phone-stats.webp"]')).toBeVisible()

    // Préférence conservée au rechargement.
    await page.reload()
    await expect(html).toHaveClass(/\bdark\b/)
    await expect(page.locator('#demo img[src="/marketing/phone-home.webp"]')).toBeAttached()
  })

  test('hero : un seul logo, kicker multiplateforme, deux écrans de l’app dès l’arrivée', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/')
    await prepareStablePage(page)

    const hero = page.locator('main > section').first()
    await expect(hero.getByText('Android, Wear OS et web')).toBeVisible()
    // Le logo ne figure plus que dans l'en-tête.
    await expect(page.locator('main img[alt="RCoach"]')).toHaveCount(0)

    const screens = page.getByTestId('hero-screens')
    await expect(screens.getByTestId('demo-active')).toBeVisible()
    await expect(screens.locator('img[src="/marketing/phone-diet-light.webp"]')).toBeVisible()

    const viewport = page.viewportSize()!
    const h1 = await page.getByRole('heading', { level: 1 }).boundingBox()
    const demo = await screens.locator('.marketing-phone-frame--live').boundingBox()
    // Sur mobile, le H1 monte sous l'en-tête ; partout, la séance dépasse au-dessus du pli.
    if (isMobile) expect(h1!.y).toBeLessThan(160)
    expect(demo!.y).toBeLessThan(viewport.height - 120)
  })

  test('accueil : texte courant ≥ 16 px et libellés ≥ 13 px', async ({ page }) => {
    await page.goto('/')
    await prepareStablePage(page)

    const sizes = await mainTextSizes(page, 16)
    expect(sizes.smallest, `plus petit texte : « ${sizes.smallestText} »`).toBeGreaterThanOrEqual(13)
    expect(sizes.smallRunningText).toEqual([])
  })

  test('preuve sociale masquée tant que les chiffres réels sont vides', async ({ page }) => {
    await page.goto('/')
    await prepareStablePage(page)
    await expect(page.getByTestId('social-proof')).toHaveCount(0)
  })

  test('mobile : un seul CTA dans le hero, barre collante avec Google Play au défilement', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Barre collante et hero mobile : projet chromium-mobile')
    await page.goto('/')
    await prepareStablePage(page)

    const hero = page.locator('main > section').first()
    await expect(hero.getByRole('link', { name: /Google Play/ })).toBeHidden()
    await expect(hero.getByRole('link', { name: 'Commencer gratuitement' })).toBeVisible()

    await page.mouse.wheel(0, 900)
    const sticky = page.locator('.marketing-sticky-convert')
    await expect(sticky.getByRole('link', { name: /Google Play/ })).toBeVisible()
    await expect(sticky.getByRole('link', { name: 'Commencer gratuit' })).toBeVisible()
  })
})
