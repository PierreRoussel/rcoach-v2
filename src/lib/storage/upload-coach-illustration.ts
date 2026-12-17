import type { NhostClient } from '@nhost/nhost-js'

import { EXERCISE_DEMO_BUCKET_ID } from '@/lib/storage/exercise-demo'

const MAX_IMAGE_WIDTH = 800

export async function resizeImage(file: File, maxWidth = MAX_IMAGE_WIDTH): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxWidth / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Impossible de préparer l’image.')
  }
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Impossible de compresser l’image.'))
          return
        }
        resolve(blob)
      },
      'image/jpeg',
      0.85,
    )
  })
}

export async function uploadCoachIllustration(
  nhost: NhostClient,
  file: File,
): Promise<string> {
  const blob = await resizeImage(file)
  const uploadFile = new File([blob], 'coach-illustration.jpg', {
    type: 'image/jpeg',
  })

  const response = await nhost.storage.uploadFiles({
    'bucket-id': EXERCISE_DEMO_BUCKET_ID,
    'file[]': [uploadFile],
  })

  const fileId = response.body.processedFiles?.[0]?.id
  if (!fileId) {
    throw new Error('Échec de l’envoi de l’illustration coach.')
  }

  return fileId
}