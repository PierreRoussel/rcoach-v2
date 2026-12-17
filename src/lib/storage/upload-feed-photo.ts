import type { NhostClient } from '@nhost/nhost-js'

import { resizeImageToWebp } from '@/lib/storage/upload-avatar'

const FEED_PHOTO_BUCKET_ID = 'feed-photos'
const FEED_PHOTO_MAX_SIZE = 1080

/**
 * Télécharge une photo du fil avec la session (jeton) et renvoie une URL locale `blob:`.
 * Les photos ne sont plus lisibles anonymement (audit sécurité H4) : un `<img src>` direct
 * vers le stockage échouerait, l'appel authentifié applique la règle « auteur + amis ».
 */
export async function fetchFeedPhotoObjectUrl(nhost: NhostClient, fileId: string): Promise<string> {
  const response = await nhost.storage.getFile(fileId)
  const blob = response.body
  if (!(blob instanceof Blob) || blob.size === 0) {
    throw new Error('Photo indisponible.')
  }
  return URL.createObjectURL(blob)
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
