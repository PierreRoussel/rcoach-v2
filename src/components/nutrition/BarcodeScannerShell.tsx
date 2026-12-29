import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AlertCircle, Keyboard, X } from 'lucide-react'
import { createPortal } from 'react-dom'

import { Button } from '@/components/ui/button'
import { normalizeManualBarcode } from '@/lib/nutrition/manual-barcode'
import type { ScanMode } from '@/lib/nutrition/pwa-barcode-scanner'
import { cn } from '@/lib/utils'

type BarcodeScannerShellProps = {
  mode?: ScanMode
  open: boolean
  onClose: () => void
  status: 'idle' | 'starting' | 'scanning' | 'error'
  errorMessage: string | null
  video?: ReactNode
  frameTransparent?: boolean
  /** Relance l'ouverture de la caméra après une erreur. */
  onRetry?: () => void
  /** Code saisi au clavier (étiquette illisible, caméra refusée). */
  onManualSubmit?: (barcode: string) => void
}

export function BarcodeScannerShell({
  mode = 'food',
  open,
  onClose,
  status,
  errorMessage,
  video,
  frameTransparent = false,
  onRetry,
  onManualSubmit,
}: BarcodeScannerShellProps) {
  const [manualOpen, setManualOpen] = useState(false)
  const [manualValue, setManualValue] = useState('')
  const [manualError, setManualError] = useState<string | null>(null)
  const manualInputRef = useRef<HTMLInputElement>(null)

  // Saisie manuelle ouverte par l'utilisateur (« Saisir le code ») : focus sur le champ.
  useEffect(() => {
    if (manualOpen) {
      manualInputRef.current?.focus()
    }
  }, [manualOpen])

  if (!open) {
    return null
  }

  function resetManual() {
    setManualOpen(false)
    setManualValue('')
    setManualError(null)
  }

  function handleClose() {
    resetManual()
    onClose()
  }

  function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const barcode = normalizeManualBarcode(manualValue)
    if (!barcode) {
      setManualError('Saisissez les 8 à 14 chiffres sous le code-barres.')
      return
    }
    resetManual()
    onManualSubmit?.(barcode)
  }

  const manualEntryButton = onManualSubmit ? (
    <Button
      type="button"
      variant="outline"
      className="h-12 flex-1 border-white/30 text-white"
      onClick={() => setManualOpen(true)}
      data-testid="barcode-manual-entry"
    >
      <Keyboard className="size-4" aria-hidden />
      Saisir le code
    </Button>
  ) : null

  return createPortal(
    <div
      className={cn(
        'barcode-scanner-modal fixed inset-0 z-[100] flex flex-col',
        frameTransparent ? 'bg-transparent' : 'bg-black',
      )}
    >
      {video}

      <div className="barcode-scanner-modal__chrome relative z-10 flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 rounded-full border-white/20 bg-black/40 text-white hover:bg-black/60"
            onClick={handleClose}
            aria-label="Fermer le scanner"
          >
            <X className="size-5" />
          </Button>
          <p className="font-display text-sm font-bold text-white">
            {mode === 'qr' ? 'Scanner le QR du cours' : 'Scanner un code-barres'}
          </p>
          <div className="size-11" />
        </div>

        <div className="flex flex-1 items-center justify-center px-8">
          <div
            className={cn(
              'relative w-full max-w-sm rounded-2xl border-2 border-white/70',
              mode === 'qr' ? 'aspect-square' : 'aspect-[4/3]',
              frameTransparent ? 'bg-transparent' : 'bg-black/20',
            )}
          >
            <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 border-y border-white/20" />
          </div>
        </div>

        <div className="space-y-3 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center">
          {manualOpen ? (
            <form
              className="mx-auto max-w-sm space-y-2 text-left"
              onSubmit={handleManualSubmit}
              noValidate
            >
              <label htmlFor="barcode-manual-input" className="text-sm font-semibold text-white">
                Code-barres
              </label>
              <div className="flex gap-2">
                <input
                  id="barcode-manual-input"
                  value={manualValue}
                  onChange={(event) => {
                    setManualValue(event.target.value)
                    setManualError(null)
                  }}
                  inputMode="numeric"
                  autoComplete="off"
                  enterKeyHint="search"
                  ref={manualInputRef}
                  placeholder="3017620422003"
                  aria-invalid={manualError ? true : undefined}
                  aria-describedby={manualError ? 'barcode-manual-error' : undefined}
                  className="h-12 min-w-0 flex-1 rounded-2xl bg-white px-4 font-data text-base text-black outline-none focus-visible:outline-3 focus-visible:outline-focus"
                />
                <Button type="submit" variant="default" className="h-12 shrink-0 px-5">
                  Valider
                </Button>
              </div>
              {manualError ? (
                <p id="barcode-manual-error" role="alert" className="text-sm font-semibold text-white">
                  {manualError}
                </p>
              ) : null}
              <button
                type="button"
                className="min-h-11 text-sm font-semibold text-white/80 underline-offset-4 hover:underline"
                onClick={resetManual}
              >
                Revenir au scan
              </button>
            </form>
          ) : status === 'starting' ? (
            <p className="text-sm text-white/80" role="status">
              Ouverture de la caméra…
            </p>
          ) : status === 'error' ? (
            <>
              <p className="text-sm font-semibold text-white" role="alert">
                <AlertCircle
                  className="mr-1.5 inline-block size-4 align-[-0.1875em]"
                  aria-hidden="true"
                />
                {errorMessage ?? "Impossible d'ouvrir la caméra."}
              </p>
              {onRetry ? (
                <div className="mx-auto flex max-w-sm gap-2">
                  {manualEntryButton ?? (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-12 flex-1 border-white/30 text-white"
                      onClick={handleClose}
                    >
                      Fermer
                    </Button>
                  )}
                  <Button type="button" variant="pill" className="flex-1" onClick={onRetry}>
                    Réessayer
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <p className="text-sm text-white/80">
                {mode === 'qr'
                  ? 'Vise le QR code affiché par le coach.'
                  : 'Placez le code-barres dans le cadre. La détection est automatique.'}
              </p>
              {manualEntryButton ? (
                <div className="mx-auto flex max-w-sm">{manualEntryButton}</div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
