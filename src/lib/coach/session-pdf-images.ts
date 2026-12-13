import type { NhostClient } from '@nhost/nhost-js'

import { getExerciseDemoFileUrl } from '@/lib/storage/exercise-demo'

const MAX_DATA_URL_WIDTH = 800

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Lecture image impossible'))
    reader.readAsDataURL(blob)
  })
}

async function resizeBlobForPdf(blob: Blob, maxWidth = MAX_DATA_URL_WIDTH): Promise<Blob> {
  const bitmap = await createImageBitmap(blob)
  const scale = Math.min(1, maxWidth / Math.max(bitmap.width, bitmap.height))
  if (scale >= 1) {
    bitmap.close()
    return blob
  }

  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    return blob
  }
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (next) => {
        if (!next) {
          reject(new Error('Compression image impossible'))
          return
        }
        resolve(next)
      },
      'image/jpeg',
      0.82,
    )
  })
}

export async function resolveCoachIllustrationDataUrl(
  nhost: NhostClient,
  fileId: string,
): Promise<string | null> {
  const url = getExerciseDemoFileUrl(nhost, fileId)
  if (!url) {
    return null
  }

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${nhost.getUserSession()?.accessToken ?? ''}`,
    },
  })

  if (!response.ok) {
    return null
  }

  const blob = await response.blob()
  const resized = await resizeBlobForPdf(blob)
  return blobToDataUrl(resized)
}