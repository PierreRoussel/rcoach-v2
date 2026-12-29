import { expect, test as base, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { COACH, liveServer, memoryBackend, type LiveBackend, type LiveServer } from './live-room'
import { startFakeSfu } from './live-sfu'

/**
 * Un cours entier avec de vraies vidéos (caméras factices de Chromium) : un coach, un inscrit et un
 * invité, chacun dans son navigateur. Rien ne sort de la machine.
 */
export type Cast = { coach: Page; person: Page; guest: Page; server: LiveServer }

/** `backend` : règles simulées par défaut. */
export const liveTest = (backend: () => LiveBackend | Promise<LiveBackend> = () => memoryBackend({ karim: 'Karim' })) =>
  base.extend<{ cast: Cast }>({
  cast: async ({ playwright, launchOptions, baseURL, viewport, isMobile, hasTouch }, provide) => {
    const browser: Browser = await playwright.chromium.launch({
      ...launchOptions,
      args: [
        ...(launchOptions.args ?? []),
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--allow-loopback-in-peer-connection',
        '--disable-features=WebRtcHideLocalIpsWithMdns',
        '--autoplay-policy=no-user-gesture-required',
      ],
    })
    const context = (options: Parameters<Browser['newContext']>[0] = {}): Promise<BrowserContext> =>
      browser.newContext({
        baseURL,
        timezoneId: 'Europe/Paris',
        locale: 'fr-FR',
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
        permissions: ['camera', 'microphone'],
        ...options,
      })
    const sfu = await startFakeSfu(await context())
    const server = liveServer(await backend(), sfu.fetch)
    const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    const open = async (user: string | null, options: Parameters<Browser['newContext']>[0]) => {
      const page = await (await context(options)).newPage()
      await server.attach(page, user)
      return page
    }
    await provide({
      coach: await open(COACH, { viewport, isMobile, hasTouch }),
      person: await open('karim', phone),
      guest: await open(null, phone),
      server,
    })
    await browser.close()
  },
})

/** L'image avance vraiment : des photos sont décodées, avec une taille. */
export async function expectPlaying(page: Page, label: string | RegExp) {
  const video = page.getByLabel(label).and(page.locator('video'))
  await expect(video).toBeVisible({ timeout: 20_000 })
  await expect
    .poll(
      () =>
        video.evaluate((node: HTMLVideoElement) => node.videoWidth > 0 && node.getVideoPlaybackQuality().totalVideoFrames),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(3)
}
