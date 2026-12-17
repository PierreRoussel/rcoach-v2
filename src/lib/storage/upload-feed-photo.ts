import type { NhostClient } from '@nhost/nhost-js'

import { getAvatarPublicUrl, resizeImageToWebp } from '@/lib/storage/upload-avatar'

const FEED_PHOTO_BUCKET_ID = 'feed-photos'
const FEED_PHOTO_MAX_SIZE = 1080

export function getFeedPhotoUrl(nhost: NhostClient, fileId: string): string {
  return getAvatarPublicUrl(nhost, fileId)
}

/** Téléverse la photo d'une publication (WebP, 1080 px max) et renvoie l'identifiant du fichier. */
export async function uploadFeedPhoto(
  nhost: NhostClient,
  userId: string,
  workoutId: string,
  file: Blob,
): Promise<string> {
  const blob = await resizeImageToWebp(file, FEED_PHOTO_MAX_SIZE)
  const response = await nhost.storage.uploadFiles({
    'bucket-id': FEED_PHOTO_BUCKET_ID,
    'file[]': [blob],
    'metadata[]': [{ name: `${userId}/${workoutId}.webp` }],
  })

  const uploaded = response.body.processedFiles[0]
  if (!uploaded?.id) {
    throw new Error('Échec du téléversement de la photo.')
  }

  return uploaded.id
}

export async function deleteFeedPhoto(nhost: NhostClient, fileId: string): Promise<void> {
  try {
    await nhost.storage.deleteFile(fileId)
  } catch {
    // Nettoyage au mieux : la publication, elle, est déjà supprimée.
  }
}
