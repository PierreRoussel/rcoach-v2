import { useCallback, useRef, useState } from 'react'

import { BarcodeScannerOverlay } from '@/components/nutrition/BarcodeScannerOverlay'
import type { ScanMode } from '@/lib/nutrition/pwa-barcode-scanner'

export function useBarcodeScanner(mode: ScanMode = 'food') {
  const [open, setOpen] = useState(false)
  const resolveRef = useRef<((value: string | null) => void) | null>(null)

  const requestScan = useCallback(() => {
    return new Promise<string | null>((resolve) => {
      resolveRef.current = resolve
      setOpen(true)
    })
  }, [])

  const finish = useCallback((barcode: string | null) => {
    resolveRef.current?.(barcode)
    resolveRef.current = null
    setOpen(false)
  }, [])

  const scanner = (
    <BarcodeScannerOverlay
      mode={mode}
      open={open}
      onDetected={(barcode) => finish(barcode)}
      onClose={() => finish(null)}
    />
  )

  return { requestScan, scanner }
}
