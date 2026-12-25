import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef, type ReactNode, type RefObject } from 'react'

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
  /**
   * Visuel bord à bord en tête d'écran : le bouton retour se pose dessus, le titre passe dessous.
   */
  hero?: ReactNode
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
  hero,
  footer,
  closeLabel = 'Fermer',
  className,
  initialFocusRef,
}: FullPageDialogProps) {
  const returnFocus = useOverlayReturnFocus({
    onOpenAutoFocus: initialFocusRef ? focusOnOpen(initialFocusRef) : undefined,
  })
  const scrollRef = useRef<HTMLDivElement>(null)
  const hasHero = Boolean(hero)
  // Avec un visuel, l'étape suivante du même écran s'ouvre sur la photo, pas au milieu du contenu.
  useEffect(() => {
    if (hasHero) scrollRef.current?.scrollTo({ top: 0 })
  }, [hasHero, title])

  const closeButton = (
    <DialogPrimitive.Close asChild>
      <Button variant="ghost" size="icon" className={cn('size-11 shrink-0', hero && 'pointer-events-auto hover:bg-surface')} aria-label={closeLabel}>
        <ArrowLeft className="size-5" strokeWidth={1.75} />
      </Button>
    </DialogPrimitive.Close>
  )
  const heading = (
    <>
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
    </>
  )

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
          {hero ? (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto w-full max-w-lg px-5 pt-[calc(env(safe-area-inset-top)+16px)]">
              {closeButton}
            </div>
          ) : (
            <div className="mx-auto flex w-full max-w-lg items-start gap-3 px-5 pt-[calc(env(safe-area-inset-top)+16px)] pb-3">
              {closeButton}
              <div className="min-w-0 flex-1 pt-1">{heading}</div>
            </div>
          )}
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {hero}
            <div
              className={cn(
                'mx-auto w-full max-w-lg px-5',
                footer ? 'pb-4' : 'pb-[calc(env(safe-area-inset-bottom)+24px)]',
              )}
            >
              {hero ? <div className="pb-4">{heading}</div> : null}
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
