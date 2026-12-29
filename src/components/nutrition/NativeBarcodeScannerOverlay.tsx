import { BarcodeScanner, LensFacing } from '@capacitor-mlkit/barcode-scanning'
import type { PluginListenerHandle } from '@capacitor/core'
import { useEffect, useRef, useState } from 'react'

import { BarcodeScannerShell } from '@/components/nutrition/BarcodeScannerShell'
import { FOOD_BARCODE_FORMATS, QR_CODE_FORMATS } from '@/lib/nutrition/barcode-formats'
import { CAMERA_PERMISSION_DENIED_MESSAGE, type ScanMode } from '@/lib/nutrition/pwa-barcode-scanner'
import { vibrateSoftTick } from '@/lib/workout/timer-haptics'
import { describeActionError } from '@/lib/ui/query-error'

type NativeBarcodeScannerOverlayProps = {
  mode?: ScanMode
  open: boolean
  onDetected: (barcode: string) => void
  onClose: () => void
}

async function stopNativeScannerSession() {
  document.body.classList.remove('barcode-scanner-active')
  document.documentElement.classList.remove('barcode-scanner-active')

  try {
    await BarcodeScanner.removeAllListeners()
  } catch {
    // ignore cleanup errors
  }

  try {
    await BarcodeScanner.stopScan()
  } catch {
    // ignore cleanup errors
  }
}

export function NativeBarcodeScannerOverlay({
  mode = 'food',
  open,
  onDetected,
  onClose,
}: NativeBarcodeScannerOverlayProps) {
  const listenerRef = useRef<PluginListenerHandle | null>(null)
  const handledRef = useRef(false)
  const [status, setStatus] = useState<'idle' | 'starting' | 'scanning' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!open) {
      setStatus('idle')
      setErrorMessage(null)
      handledRef.current = false
      return
    }

    let cancelled = false

    async function startScanner() {
      setStatus('starting')
      setErrorMessage(null)
      handledRef.current = false

      try {
        const { supported } = await BarcodeScanner.isSupported()
        if (!supported) {
          throw new Error('Scanner non disponible sur cet appareil.')
        }

        const permission = await BarcodeScanner.checkPermissions()
        if (permission.camera !== 'granted') {
          const requested = await BarcodeScanner.requestPermissions()
          if (requested.camera !== 'granted') {
            throw new Error(CAMERA_PERMISSION_DENIED_MESSAGE)
          }
        }

        if (cancelled) {
          return
        }

        document.body.classList.add('barcode-scanner-active')
        document.documentElement.classList.add('barcode-scanner-active')

        listenerRef.current = await BarcodeScanner.addListener('barcodesScanned', (event) => {
          if (handledRef.current) {
            return
          }

          const barcode = event.barcodes[0]?.rawValue?.trim()
          if (!barcode) {
            return
          }

          handledRef.current = true
          vibrateSoftTick()
          void stopNativeScannerSession().finally(() => onDetected(barcode))
        })

        await BarcodeScanner.startScan({
          formats: mode === 'qr' ? QR_CODE_FORMATS : FOOD_BARCODE_FORMATS,
          lensFacing: LensFacing.Back,
        })

        if (!cancelled) {
          setStatus('scanning')
        }
      } catch (error) {
        await stopNativeScannerSession()
        if (!cancelled) {
          setStatus('error')
          setErrorMessage(
            describeActionError(error, "Impossible d'ouvrir le scanner."),
          )
        }
      }
    }

    void startScanner()

    return () => {
      cancelled = true
      void stopNativeScannerSession()
      void listenerRef.current?.remove()
      listenerRef.current = null
    }
  }, [onDetected, open, mode, attempt])

  async function handleClose() {
    await stopNativeScannerSession()
    onClose()
  }

  return (
    <BarcodeScannerShell
      mode={mode}
      open={open}
      onClose={() => void handleClose()}
      status={status}
      errorMessage={errorMessage}
      onRetry={() => setAttempt((value) => value + 1)}
      onManualSubmit={
        mode === 'qr'
          ? undefined
          : (barcode) => {
              handledRef.current = true
              void stopNativeScannerSession().finally(() => onDetected(barcode))
            }
      }
      frameTransparent
    />
  )
}
