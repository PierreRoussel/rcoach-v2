import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ isNative: false, saveFile: vi.fn() }))

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => mocks.isNative } }))
vi.mock('@capacitor/share', () => ({ Share: {} }))
vi.mock('html-to-image', () => ({ toBlob: vi.fn() }))
vi.mock('@/lib/device/save-file', () => ({ saveFile: mocks.saveFile }))

import { downloadShareImage, shareWorkoutImage } from '@/lib/workout/share-image'

const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })
const options = { title: 'Mon niveau', text: 'Et toi ?', filename: 'rcoach-niveau-force.png' }
const abort = () => Object.assign(new Error('Share canceled'), { name: 'AbortError' })

function stubNavigator(share?: (data: ShareData) => Promise<void>, canShare = true) {
  vi.stubGlobal('navigator', share ? { share, canShare: () => canShare } : {})
}

beforeEach(() => {
  mocks.isNative = false
  mocks.saveFile.mockReset().mockResolvedValue('downloaded')
})
afterEach(() => vi.unstubAllGlobals())

describe('shareWorkoutImage', () => {
  it('Android : passe par saveFile avec l’image, même si navigator.share existe', async () => {
    mocks.isNative = true
    mocks.saveFile.mockResolvedValue('shared')
    const share = vi.fn()
    stubNavigator(share)

    await expect(shareWorkoutImage(blob, options)).resolves.toBe('shared')
    expect(share).not.toHaveBeenCalled()
    expect(mocks.saveFile).toHaveBeenCalledWith({
      bytes: new Uint8Array([1, 2, 3]),
      filename: 'rcoach-niveau-force.png',
      mimeType: 'image/png',
      shareTitle: 'Mon niveau',
      shareText: 'Et toi ?',
    })
  })

  it('Android : fermer la feuille de partage est une annulation', async () => {
    mocks.isNative = true
    mocks.saveFile.mockRejectedValue(new Error('Share canceled'))
    await expect(shareWorkoutImage(blob, options)).resolves.toBe('cancelled')
  })

  it('Android : une vraie erreur remonte', async () => {
    mocks.isNative = true
    mocks.saveFile.mockRejectedValue(new Error('Écriture du fichier impossible'))
    await expect(shareWorkoutImage(blob, options)).rejects.toThrow('Écriture')
  })

  it('web : partage le fichier nommé', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    stubNavigator(share)
    await expect(shareWorkoutImage(blob, options)).resolves.toBe('shared')
    const [data] = share.mock.calls[0] as [ShareData]
    expect(data.files?.[0]?.name).toBe('rcoach-niveau-force.png')
    expect(mocks.saveFile).not.toHaveBeenCalled()
  })

  it('web : une annulation ne télécharge rien', async () => {
    stubNavigator(() => Promise.reject(abort()))
    await expect(shareWorkoutImage(blob, options)).resolves.toBe('cancelled')
    expect(mocks.saveFile).not.toHaveBeenCalled()
  })

  it.each([
    ['partage absent', undefined, true],
    ['fichiers non acceptés', vi.fn(), false],
    ['partage refusé', () => Promise.reject(new Error('NotAllowedError')), true],
  ] as const)('web : téléchargement en repli (%s)', async (_label, share, canShare) => {
    stubNavigator(share as never, canShare)
    await expect(shareWorkoutImage(blob, { title: 'Séance' })).resolves.toBe('downloaded')
    expect(mocks.saveFile).toHaveBeenCalledWith(
      expect.objectContaining({ filename: 'rcoach-seance.png' }),
    )
  })
})

describe('downloadShareImage', () => {
  it('garde le nom demandé et n’ajoute pas de texte', async () => {
    await expect(downloadShareImage(blob, options)).resolves.toBe('downloaded')
    expect(mocks.saveFile).toHaveBeenCalledWith(
      expect.objectContaining({ filename: 'rcoach-niveau-force.png', shareText: undefined }),
    )
  })
})
