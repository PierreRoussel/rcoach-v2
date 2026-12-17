import { describe, expect, it, vi } from 'vitest'

import { fetchFeedPhotoObjectUrl } from '@/lib/storage/upload-feed-photo'

function fakeNhost(body: unknown) {
  const getFile = vi.fn().mockResolvedValue({ body, status: 200, headers: new Headers() })
  return { nhost: { storage: { getFile } } as never, getFile }
}

describe('fetchFeedPhotoObjectUrl', () => {
  it('télécharge la photo via le client authentifié et renvoie une URL blob', async () => {
    const { nhost, getFile } = fakeNhost(new Blob(['img'], { type: 'image/webp' }))
    const url = await fetchFeedPhotoObjectUrl(nhost, 'file-1')
    expect(getFile).toHaveBeenCalledWith('file-1')
    expect(url.startsWith('blob:')).toBe(true)
    URL.revokeObjectURL(url)
  })

  it('échoue proprement si le stockage ne renvoie rien', async () => {
    const { nhost } = fakeNhost(new Blob([]))
    await expect(fetchFeedPhotoObjectUrl(nhost, 'file-2')).rejects.toThrow('Photo indisponible.')
  })
})
