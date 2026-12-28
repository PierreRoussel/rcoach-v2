import { readFileSync } from 'node:fs'

import { describe, expect, it, vi } from 'vitest'

import { captureMealPhoto, isMealCameraSupported, mealCameraErrorMessage, stopMealCamera } from './meal-camera'

describe('caméra du repas', () => {
  it('explique chaque échec et propose toujours une image', () => {
    const messages = ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'Autre'].map((name) =>
      mealCameraErrorMessage({ name }),
    )
    expect(new Set(messages).size).toBe(4)
    for (const message of messages) expect(message).toMatch(/choisis une image/i)
    expect(mealCameraErrorMessage(null)).toBe(messages[3])
  })

  it('se replie sur le champ fichier sans getUserMedia', () => {
    vi.stubGlobal('navigator', {})
    expect(isMealCameraSupported()).toBe(false)
    vi.unstubAllGlobals()
  })

  it('coupe toutes les pistes', () => {
    const stop = vi.fn()
    stopMealCamera({ getTracks: () => [{ stop }, { stop }] } as unknown as MediaStream)
    expect(stop).toHaveBeenCalledTimes(2)
  })

  it('ne capture rien avant la première image', async () => {
    expect(await captureMealPhoto({ videoWidth: 0, videoHeight: 0 } as HTMLVideoElement)).toBeNull()
  })

  it('Android 11+ : le manifeste déclare l’appareil photo, sinon Capacitor ouvre la galerie', () => {
    const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')
    const queries = manifest.match(/<queries>[\s\S]*?<\/queries>/)?.[0] ?? ''
    expect(queries).toContain('android.media.action.IMAGE_CAPTURE')
  })
})
