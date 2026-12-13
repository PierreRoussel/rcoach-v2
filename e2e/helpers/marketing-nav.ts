import type { Locator, Page } from '@playwright/test'

async function coachHeaderLink(page: Page): Promise<Locator> {
  const desktopNav = page.getByRole('navigation', { name: 'Navigation principale' })
  const desktopLink = desktopNav.getByRole('link', { name: 'Coach' })
  if (await desktopLink.isVisible()) {
    return desktopLink
  }

  const mobileNav = page.getByRole('navigation', { name: 'Navigation mobile' })
  if (!(await mobileNav.isVisible())) {
    await page.getByRole('button', { name: 'Ouvrir le menu' }).click()
  }

  return mobileNav.getByRole('link', { name: 'Coach' })
}

export async function expectCoachHeaderLinkVisible(page: Page): Promise<void> {
  const link = await coachHeaderLink(page)
  await link.waitFor({ state: 'visible' })
}

export async function clickCoachHeaderLink(page: Page): Promise<void> {
  const link = await coachHeaderLink(page)
  await link.click()
}