import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'

import { Button } from '@/components/ui/button'
import { useOverlayReturnFocus } from '@/hooks/useOverlayReturnFocus'
import { focusOnOpen } from '@/lib/ui/initial-focus'
import { guardOutsideDismiss } from '@/lib/ui/outside-dismiss'
import { cn } from '@/lib/utils'

type FullPageDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  /** Action principale ancrée en bas (CTA pill), hors zone scrollable. */
  footer?: ReactNode
  /** Libellé du bouton retour (« Fermer » par défaut, « Retour » pour une vue imbriquée). */
  closeLabel?: string
  className?: string
  /** Champ focalisé à l'ouverture (sinon : bouton retour, premier élément focalisable). */
  initialFocusRef?: RefObject<HTMLElement | null>
}

/**
 * Modale plein écran (mobile first) : en-tête retour + titre, contenu scrollable.
 * Fermeture : bouton retour, Échap, retour Android (`closeTopOverlayLayer`) ; un clic dans une
 * modale ouverte par-dessus (ex. son bouton « Retour ») ne ferme jamais celle-ci.
 */
export function FullPageDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  closeLabel = 'Fermer',
  className,
  initialFocusRef,
}: FullPageDialogProps) {
  const returnFocus = useOverlayReturnFocus({
    onOpenAutoFocus: initialFocusRef ? focusOnOpen(initialFocusRef) : undefined,
  })
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          data-slot="full-page-dialog"
          onOpenAutoFocus={returnFocus.onOpenAutoFocus}
          onCloseAutoFocus={returnFocus.onCloseAutoFocus}
          onPointerDownOutside={guardOutsideDismiss()}
          className={cn(
            'fixed inset-0 z-50 flex h-dvh flex-col bg-bg text-foreground outline-none',
            'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom-8 data-[state=closed]:slide-out-to-bottom-8 data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 duration-200',
            className,
          )}
        >
          <div className="mx-auto flex w-full max-w-lg items-start gap-3 px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-3">
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label={closeLabel}>
                <ArrowLeft className="size-5" strokeWidth={1.75} />
              </Button>
            </DialogPrimitive.Close>
            <div className="min-w-0 flex-1 pt-1">
              <DialogPrimitive.Title className="m-0 text-[28px] leading-[1.15] font-bold tracking-[-0.01em]">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-1 text-sm leading-[1.45] text-text2">
                  {description}
                </DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
              )}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div
              className={cn(
                'mx-auto w-full max-w-lg px-5',
                footer ? 'pb-4' : 'pb-[calc(env(safe-area-inset-bottom)+24px)]',
              )}
            >
              {children}
            </div>
          </div>
          {footer ? (
            <div className="mx-auto w-full max-w-lg px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+20px)]">
              {footer}
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
