/**
 * Caméra en direct pour la photo du repas. Le champ fichier `capture` ne suffit pas :
 * il est ignoré sur ordinateur, et une WebView Android peut ouvrir la galerie à la place.
 */
export function isMealCameraSupported() {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
}

export function openMealCamera() {
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } },
    audio: false,
  })
}

export function stopMealCamera(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop())
}

/** Image affichée par la caméra, en JPEG. Null si aucune image n'est encore arrivée. */
export async function captureMealPhoto(video: HTMLVideoElement): Promise<File | null> {
  if (!video.videoWidth || !video.videoHeight) return null
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  canvas.getContext('2d')?.drawImage(video, 0, 0)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
  return blob ? new File([blob], 'repas.jpg', { type: 'image/jpeg' }) : null
}

export function mealCameraErrorMessage(error: unknown) {
  // DOMException n'hérite pas toujours d'Error (anciennes WebView) : on lit le nom.
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Accès à la caméra refusé. Autorise-la dans les réglages, ou choisis une image.'
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'Aucune caméra trouvée sur cet appareil. Choisis une image.'
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'La caméra est déjà utilisée par une autre application. Ferme-la, ou choisis une image.'
  }
  return 'Impossible d’ouvrir la caméra. Choisis une image.'
}
