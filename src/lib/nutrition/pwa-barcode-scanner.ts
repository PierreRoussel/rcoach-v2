const PWA_BARCODE_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
] as const

export type ScanMode = 'food' | 'qr'

export type PwaBarcodeScanSession = {
  stop: () => void
}

async function ensureBarcodeDetector() {
  if (typeof window === 'undefined') {
    throw new Error('Scanner indisponible hors navigateur.')
  }

  // L'app Android lit les codes avec ML Kit (BarcodeScannerOverlay) : elle n'embarque pas ce repli.
  if (import.meta.env.MODE !== 'android' && !('BarcodeDetector' in window)) {
    await import('barcode-detector/ponyfill')
  }

  const BarcodeDetectorCtor = (
    window as Window & {
      BarcodeDetector?: new (options?: { formats?: string[] }) => {
        detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>
      }
    }
  ).BarcodeDetector

  if (!BarcodeDetectorCtor) {
    throw new Error('Scanner non disponible sur ce navigateur.')
  }

  return BarcodeDetectorCtor
}

export async function isPwaBarcodeScanSupported() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return false
  }

  try {
    await ensureBarcodeDetector()
    return true
  } catch {
    return false
  }
}

export async function startPwaBarcodeScan(
  video: HTMLVideoElement,
  onDetected: (barcode: string) => void,
  mode: ScanMode = 'food',
): Promise<PwaBarcodeScanSession> {
  const BarcodeDetectorClass = await ensureBarcodeDetector()
  const detector = new BarcodeDetectorClass({ formats: mode === 'qr' ? ['qr_code'] : [...PWA_BARCODE_FORMATS] })

  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
    audio: false,
  })

  video.srcObject = stream
  video.setAttribute('playsinline', 'true')
  await video.play()

  let stopped = false
  const intervalId = window.setInterval(() => {
    if (stopped || video.readyState < HTMLMediaElement.HAVE_ENOUGH_DATA) {
      return
    }

    void detector
      .detect(video)
      .then((barcodes) => {
        if (stopped) {
          return
        }

        const barcode = barcodes[0]?.rawValue?.trim()
        if (barcode) {
          stopped = true
          onDetected(barcode)
        }
      })
      .catch(() => {
        // ignore frame-level detection errors
      })
  }, 250)

  return {
    stop: () => {
      if (stopped) {
        return
      }

      stopped = true
      window.clearInterval(intervalId)
      stream.getTracks().forEach((track) => track.stop())
      video.srcObject = null
    },
  }
}

/** Message affiché quand l'accès à la caméra est refusé (web et natif). */
export const CAMERA_PERMISSION_DENIED_MESSAGE =
  "Accès à la caméra refusé. Autorisez l'appareil photo dans les réglages, puis réessayez."

export function mapPwaCameraError(error: unknown) {
  // DOMException n'hérite pas toujours d'Error (WebView anciennes) : on lit le nom.
  const name =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name: unknown }).name)
      : null

  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return CAMERA_PERMISSION_DENIED_MESSAGE
  }

  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'Aucune caméra disponible sur cet appareil.'
  }

  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'La caméra est déjà utilisée par une autre application.'
  }

  return error instanceof Error && error.message
    ? error.message
    : "Impossible d'ouvrir la caméra."
}
