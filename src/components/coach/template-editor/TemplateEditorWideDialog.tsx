import type { ReactNode } from 'react'

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

/**
 * Modale desktop large de l'éditeur de modèle coach :
 * en-tête + actions, formulaire à gauche, schéma musculaire à droite.
 */
export function TemplateEditorWideDialog({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent
        data-testid="template-editor-dialog"
        className="[&>button:last-child]:hidden flex h-[92dvh] w-[min(96vw,1280px)] max-w-none sm:max-w-none flex-col gap-0 overflow-hidden rounded-[20px] border-0 bg-bg p-0 shadow-none outline-none"
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">{description}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  )
}

/** Contenu de la modale large : barre d'en-tête fixe et deux colonnes défilantes. */
export function TemplateEditorWideLayout({
  eyebrow,
  heading,
  description,
  actions,
  aside,
  children,
}: {
  eyebrow: string
  heading: string
  description?: string
  actions: ReactNode
  aside: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-line bg-surface px-6 py-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
            {eyebrow}
          </p>
          <h2 className="m-0 truncate text-lg font-bold text-text">{heading}</h2>
          {description ? <p className="m-0 text-[13px] text-text2">{description}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_360px] gap-6 overflow-hidden px-6 py-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-h-0 overflow-y-auto pr-1">{children}</div>
        <div className="min-h-0 overflow-y-auto">{aside}</div>
      </div>
    </>
  )
}
