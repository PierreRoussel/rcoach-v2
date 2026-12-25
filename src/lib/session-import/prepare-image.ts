/** Photo → JPEG ≤ 1 600 px de grand côté (~300 Ko), orientation EXIF appliquée. */
export const IMAGE_MAX_SIDE = 1600
export const IMAGE_JPEG_QUALITY = 0.8

export type PreparedImage = {
  /** JPEG base64 sans préfixe data:, envoyé à la fonction. */
  base64: string
  dataUrl: string
  width: number
  height: number
}

export function fitWithin(width: number, height: number, maxSide = IMAGE_MAX_SIDE) {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/** rotation en degrés, multiple de 90 (choisie par l'utilisateur avant envoi). */
export async function prepareImage(
  file: Blob,
  rotation = 0,
  maxSide = IMAGE_MAX_SIDE,
): Promise<PreparedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Ce fichier n’est pas une image.')
  }

  // imageOrientation: 'from-image' applique la rotation EXIF.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const fitted = fitWithin(bitmap.width, bitmap.height, maxSide)
  const quarter = ((((rotation / 90) % 4) + 4) % 4) as 0 | 1 | 2 | 3
  const swap = quarter % 2 === 1

  const canvas = document.createElement('canvas')
  canvas.width = swap ? fitted.height : fitted.width
  canvas.height = swap ? fitted.width : fitted.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas indisponible.')

  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate((quarter * Math.PI) / 2)
  context.drawImage(bitmap, -fitted.width / 2, -fitted.height / 2, fitted.width, fitted.height)
  bitmap.close()

  const dataUrl = canvas.toDataURL('image/jpeg', IMAGE_JPEG_QUALITY)
  return {
    dataUrl,
    base64: dataUrl.slice(dataUrl.indexOf(',') + 1),
    width: canvas.width,
    height: canvas.height,
  }
}
