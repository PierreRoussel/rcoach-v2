import type { NhostClient } from '@nhost/nhost-js'
import { generateServiceUrl } from '@nhost/nhost-js'

export const CATALOG_MEDIA_BUCKET_ID = 'catalog-media'

/** Largeur cible : couverture 16:9 (1600) ou bannière 21:9 (2100). */
export type CatalogMediaKind = 'cover' | 'banner'

const MAX_WIDTH: Record<CatalogMediaKind, number> = { cover: 1600, banner: 2100 }

/** URL publique d'un visuel ; `width` utilise le redimensionnement à la volée de Nhost Storage. */
export function getCatalogMediaUrl(
  fileId: string | null | undefined,
  width?: number,
): string | null {
  if (!fileId) {
    return null
  }
  const subdomain = import.meta.env.VITE_NHOST_SUBDOMAIN
  const region = import.meta.env.VITE_NHOST_REGION
  if (!subdomain || !region) {
    return null
  }
  const base = `${generateServiceUrl('storage', subdomain, region)}/files/${fileId}`
  return width ? `${base}?w=${width}&q=80` : base
}

export function validateCatalogImageFile(file: File): string | null {
  if (!file.type.startsWith('image/')) {
    return 'Le fichier doit être une image (JPG, PNG ou WebP).'
  }
  if (file.size > 15 * 1024 * 1024) {
    return 'Image trop lourde (15 Mo maximum).'
  }
  return null
}

async function resizeToJpeg(file: File, maxWidth: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxWidth / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Impossible de préparer l’image.')
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Impossible de compresser l’image.'))),
      'image/jpeg',
      0.85,
    )
  })
}

/** Envoie un visuel du catalogue (admin) et renvoie l'id du fichier. */
export async function uploadCatalogMedia(
  nhost: NhostClient,
  file: File,
  kind: CatalogMediaKind,
): Promise<string> {
  const invalid = validateCatalogImageFile(file)
  if (invalid) {
    throw new Error(invalid)
  }
  const blob = await resizeToJpeg(file, MAX_WIDTH[kind])
  const response = await nhost.storage.uploadFiles({
    'bucket-id': CATALOG_MEDIA_BUCKET_ID,
    'file[]': [blob],
    'metadata[]': [{ name: `catalog-${kind}-${Date.now()}.jpg` }],
  })
  const fileId = response.body.processedFiles[0]?.id
  if (!fileId) {
    throw new Error('Échec de l’envoi de l’image.')
  }
  return fileId
}
