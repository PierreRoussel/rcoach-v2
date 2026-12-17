import type { NhostClient } from '@nhost/nhost-js'

import { resizeImage } from '@/lib/storage/upload-coach-illustration'

/** Bucket des illustrations d'exercices créés / modifiés par un utilisateur. */
export const EXERCISE_ILLUSTRATION_BUCKET_ID = 'exercise-illustrations'

export const EXERCISE_ILLUSTRATION_MAX_BYTES = 10 * 1024 * 1024

/** Message d'erreur si le fichier ne peut pas servir d'illustration, sinon `null`. */
export function validateExerciseIllustrationFile(file: Pick<File, 'type' | 'size'>): string | null {
  if (!file.type.startsWith('image/')) {
    return 'Choisissez une image (JPG, PNG, WebP…).'
  }
  if (file.size > EXERCISE_ILLUSTRATION_MAX_BYTES) {
    return 'Image trop lourde (10 Mo maximum).'
  }
  return null
}

export async function uploadExerciseIllustration(
  nhost: NhostClient,
  file: File,
): Promise<string> {
  const invalid = validateExerciseIllustrationFile(file)
  if (invalid) {
    throw new Error(invalid)
  }

  const blob = await resizeImage(file, 1200)
  const uploadFile = new File([blob], 'exercise-illustration.jpg', { type: 'image/jpeg' })

  const response = await nhost.storage.uploadFiles({
    'bucket-id': EXERCISE_ILLUSTRATION_BUCKET_ID,
    'file[]': [uploadFile],
  })

  const fileId = response.body.processedFiles?.[0]?.id
  if (!fileId) {
    throw new Error("Échec de l'envoi de l'illustration.")
  }

  return fileId
}
