import fs from 'node:fs'

import { expect, type Page } from '@playwright/test'

/** Enregistre l'image affichée et vérifie que c'est un PNG de story, 1080 × 1920. */
export async function saveInviteImage(page: Page): Promise<Buffer> {
  const button = page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' })
  await expect(button).toBeEnabled()
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  expect(download.suggestedFilename()).toBe('rcoach-invitation.png')
  const png = fs.readFileSync(await download.path())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920])
  return png
}
