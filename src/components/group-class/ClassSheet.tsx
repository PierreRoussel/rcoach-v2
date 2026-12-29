import type { ReactNode } from 'react'

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { BREAKPOINT_QUERIES, useMediaQuery } from '@/hooks/useMediaQuery'

/** Feuille en bas sur mobile, fenêtre centrée sur ordinateur. */
export function ClassSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  children: ReactNode
}) {
  const isDesktop = useMediaQuery(BREAKPOINT_QUERIES.md)
  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="flex max-h-[88dvh] flex-col gap-4 overflow-y-auto rounded-[20px] border-0 bg-surface p-6 shadow-none sm:max-w-[520px]"
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <DialogTitle className="pr-8 text-xl leading-tight font-bold">{title}</DialogTitle>
          {description ? (
            <DialogDescription className="text-sm text-text2">{description}</DialogDescription>
          ) : null}
          {children}
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        className="rounded-t-[28px]! border-0 bg-surface data-[vaul-drawer-direction=bottom]:max-h-[92dvh]"
        {...(description ? {} : { 'aria-describedby': undefined })}
      >
        <div
          data-vaul-no-drag
          className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto overscroll-contain px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          <DrawerTitle className="text-xl leading-tight font-bold">{title}</DrawerTitle>
          {description ? (
            <DrawerDescription className="text-sm text-text2">{description}</DrawerDescription>
          ) : null}
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  )
}
